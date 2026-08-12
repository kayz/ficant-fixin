import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

// Global reset — keep it minimal, component styles use CSS Modules.
import "./reset.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
