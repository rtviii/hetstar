/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["molstar", "@dynamic-pdb/hetkit", "@dynamic-pdb/hetstar"],
  // the docs are pages under /docs; the notes they replaced are kept as a static file, and
  // their old address leads to the new overview
  async redirects() {
    return [{ source: "/docs/metrics", destination: "/docs", permanent: false }];
  },
};

export default nextConfig;
