import type { NextConfig } from 'next';

function resolveApiOrigins(): { httpOrigin: string; wsOrigin: string } {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:4000/api/v1';
  try {
    const parsed = new URL(raw);
    const httpOrigin = parsed.origin;
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return {
      httpOrigin,
      wsOrigin: `${wsProtocol}//${parsed.host}`,
    };
  } catch {
    return {
      httpOrigin: 'http://localhost:4000',
      wsOrigin: 'ws://localhost:4000',
    };
  }
}

const { httpOrigin, wsOrigin } = resolveApiOrigins();
const isProd = process.env.NODE_ENV === 'production';

const cspDirectives = [
  "default-src 'self'",
  isProd ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: ${httpOrigin}`,
  "font-src 'self' data: https:",
  `connect-src 'self' ${httpOrigin} ${wsOrigin} https://checkout.stripe.com https://api.stripe.com`,
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://checkout.stripe.com https://js.stripe.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  transpilePackages: ['@scenovix/shared', '@scenovix/ui'],
  experimental: {
    optimizePackageImports: ['lucide-react', '@scenovix/shared', 'framer-motion'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  async headers() {
    const baseHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
      { key: 'Content-Security-Policy', value: cspDirectives.join('; ') },
    ];

    if (isProd) {
      baseHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    }

    return [
      {
        source: '/(.*)',
        headers: baseHeaders,
      },
    ];
  },
};

export default nextConfig;
