/** @type {import('next').NextConfig} */
module.exports = {
  output: 'standalone',
  allowedDevOrigins: ['localhost', '127.0.0.1', '192.168.50.233'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        port: '',
        pathname: '**'
      }
    ]
  }
}
