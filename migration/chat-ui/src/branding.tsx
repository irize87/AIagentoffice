import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchPublicConfig, type PublicConfig } from "./api";

/** Gateway `/api/public/config` 를 받기 전 기본 표기 */
const DEFAULT_CONFIG: PublicConfig = {
  service_name: "AI Agent Office",
  org_name: "",
  support_contact: "",
  signup_mode: "approval",
  consent_version: "",
};

const BrandingContext = createContext<PublicConfig>(DEFAULT_CONFIG);

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicConfig>(DEFAULT_CONFIG);

  useEffect(() => {
    let cancelled = false;
    fetchPublicConfig()
      .then((c) => {
        if (!cancelled) setConfig({ ...DEFAULT_CONFIG, ...c });
      })
      .catch(() => {
        /* Gateway 미기동 시 기본 표기 유지 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.title = config.org_name
      ? `${config.service_name} | ${config.org_name}`
      : config.service_name;
  }, [config.service_name, config.org_name]);

  return <BrandingContext.Provider value={config}>{children}</BrandingContext.Provider>;
}

export function useBranding(): PublicConfig {
  return useContext(BrandingContext);
}
