/* global globalThis */
import * as ort from 'onnxruntime-web/wasm';
import { SwinFoodClassifier, ZeroShotFoodClassifier, FusionScorer, FoodRecognizer } from './food-recognition/index.js';
import { SlimSamSegmenter } from './food-segmentation/index.js';
import { detectPlateEllipse, PortionEstimator } from './portion-estimator/index.js';
import { buildPlate, proposeRegions } from './plate-analyzer/index.js';
import { loadModelBytes } from './model-cache.js';
import { readAsset } from './assets';
import { loadUsda, lookupNutrition } from '../usda.service';

let sessions;
async function prepare(base) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = `${base}/wasm/`;
  const [config, vocab, meta, embeddings, probeMeta, probeBytes, usda] = await Promise.all([
    readAsset(`${base}/models/swin-food101/config.json`),
    readAsset(`${base}/data/vocabulary.json`),
    readAsset(`${base}/data/label-embeddings.json`),
    readAsset(`${base}/data/label-embeddings.bin`, 'arrayBuffer'),
    readAsset(`${base}/data/probe.json`),
    readAsset(`${base}/data/probe.bin`, 'arrayBuffer'),
    loadUsda(base),
  ]);
  const labels = Object.entries(config.id2label).sort(([a], [b]) => a - b).map(([, label]) => label);
  const weights = new Float32Array(probeBytes);
  const offset = probeMeta.classes.length * probeMeta.dim;
  const probe = {
    classes: probeMeta.classes,
    weights: weights.subarray(0, offset), bias: weights.subarray(offset),
    index: new Map(probeMeta.classes.map((label, i) => [label, i])),
    trusted: probeMeta.trusted ? new Set(probeMeta.trusted) : null,
    trustedWhole: probeMeta.trustedWhole ? new Set(probeMeta.trustedWhole) : null,
  };
  const model = (path) => loadModelBytes(`${base}/models/${path}`);
  const [swinBytes, clipBytes, encoder, decoder] = await Promise.all([
    model('swin-food101/onnx/model_int8.onnx'),
    model('mobileclip-s2/onnx/vision_model_fp16.onnx'),
    model('slimsam/onnx/vision_encoder_quantized.onnx'),
    model('slimsam/onnx/prompt_encoder_mask_decoder_quantized.onnx'),
  ]);
  const swin = await SwinFoodClassifier.load(ort, swinBytes, labels);
  const clip = await ZeroShotFoodClassifier.load(ort, clipBytes, {
    labels: vocab.map(({ id }) => id), matrix: new Float32Array(embeddings),
    dim: meta.dim, logitScale: meta.logitScale,
  }, { probe });
  return {
    recognizer: new FoodRecognizer(swin, clip, new FusionScorer(vocab)),
    segmenter: await SlimSamSegmenter.load(ort, encoder, decoder), usda,
  };
}

function toDish(usda, { id, grams, prob }) {
  const macros = lookupNutrition(usda, id, grams);
  return macros && { ...macros, name: macros.foodName, confidence: prob, servingSize: `~${Math.round(grams)} g` };
}

function resultFor(dishes, preliminary = false) {
  return {
    dishes, confidence: dishes.length ? Math.min(...dishes.map((dish) => dish.confidence)) : 0,
    source: 'edge-onnx', preliminary,
  };
}

async function analyze(image, base, publish) {
  const { recognizer, segmenter, usda } = await (sessions ??= prepare(base));
  const whole = await recognizer.recognize(image, { whole: true });
  const best = whole.isFood && whole.top.find(({ id }) => usda.food(id));
  const food = best && usda.food(best.id);
  const usualServing = food?.verifiedServingG ?? food?.prior?.servingG;
  if (usualServing > 0) {
    publish(resultFor([toDish(usda, { ...best, grams: usualServing })], true));
  }
  const plate = detectPlateEllipse(image);
  await segmenter.setImage(image);
  const { regions, dominant } = await proposeRegions({
    segment: (points) => segmenter.segment(points), width: image.width, height: image.height, plate,
  });
  const items = await buildPlate({
    image, regions, dominant, imageTop: whole.isFood ? whole.top : [], plate,
    classify: (crop) => recognizer.recognize(crop), foodById: (id) => usda.food(id),
    estimator: new PortionEstimator(),
  });
  return resultFor(items.map((item) => toDish(usda, item)).filter(Boolean));
}

let queue = Promise.resolve();
globalThis.onmessage = ({ data: { id, image, base } }) => {
  queue = queue.then(async () => {
    try {
      const result = await analyze(image, base, (preliminary) => globalThis.postMessage({ id, preliminary }));
      globalThis.postMessage({ id, result });
    } catch (error) {
      globalThis.postMessage({ id, error: error.message });
    }
  });
};
