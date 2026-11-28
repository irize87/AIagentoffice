import React from "react";
import ReactDOM from "react-dom/client";
import App from "../../migration/chat-ui/src/App";
import { BrandingProvider } from "../../migration/chat-ui/src/branding";
import "../../migration/chat-ui/src/index.css";
import { DemoChrome } from "./DemoChrome";
import "./demo.css";
import { installDemoWebSocket } from "./demoSocket";
import { installDemoFetch } from "./mockBackend";

installDemoWebSocket();
installDemoFetch();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DemoChrome />
    <div className="demo-app">
      <BrandingProvider>
        <App />
      </BrandingProvider>
    </div>
  </React.StrictMode>
);
