import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./components/Dashboard";
import TutorialModal from "./components/TutorialModal";
import GameOverModal from "./components/GameOverModal";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
      <TutorialModal />
      <GameOverModal />
    </BrowserRouter>
  );
}
