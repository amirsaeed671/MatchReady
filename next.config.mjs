/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // Konva's node entry tries to require the native `canvas` package, which
    // is not installed (and not needed in the browser). Externalize it so
    // `next build` does not choke resolving it. See implementation plan §1.
    config.externals = [...(config.externals ?? []), { canvas: "canvas" }];
    return config;
  },
};

export default nextConfig;
