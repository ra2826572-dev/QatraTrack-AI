import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    '**.run.app',
    '**.a.run.app',
    '**.asia-southeast1.run.app',
    '**.us-central1.run.app',
    '**.us-west1.run.app',
    '**.europe-west1.run.app',
    'aistudio.google.com',
    'makersuite.google.com',
    '**.google.com',
    '**.corp.google.com',
    '**.googleusercontent.com',
    '**.usercontent.goog',
    'localhost',
    '127.0.0.1',
  ],
};

export default nextConfig;
