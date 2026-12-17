import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";

import App from "./App";
import useAppStore from "./store/useAppStore";
import { startDiarySync } from "./services/offlineDiary.service";

startDiarySync((calorieEntries, diarySyncError, profile) => {
  useAppStore.setState({
    calorieEntries, diarySyncError,
    calorieGoals: {
      calories: profile?.calorieGoal ?? 2000, protein: profile?.proteinGoal ?? 150,
      carbs: profile?.carbsGoal ?? 250, fat: profile?.fatGoal ?? 65,
    },
  });
});

const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);

window.addEventListener("load", () => {
  if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/edge-sw.js`)
      .catch((error) => console.error("Offline shell installation failed", error));
  }
});
