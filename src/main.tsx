import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { SiteDataProvider } from "./context/SiteData";
import { ToastProvider } from "./context/Toast";
import "./styles/base.css";
import "./styles/site.css";
import "./styles/admin.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <SiteDataProvider>
          <App />
        </SiteDataProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
