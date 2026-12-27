import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@payment-platform/shared"],
};

export default nextConfig;
