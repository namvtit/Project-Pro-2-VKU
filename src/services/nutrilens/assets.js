export async function readAsset(url, format = 'json') {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Edge asset ${url}: HTTP ${response.status}`);
  return response[format]();
}
