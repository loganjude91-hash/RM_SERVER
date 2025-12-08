import os from 'os';
import https from 'https';
import http from 'http';

const normalizeIp = (value = '') => {
  if (!value) return '';
  const raw = Array.isArray(value) ? value[0] : value;
  return raw.replace('::ffff:', '').split(',')[0].trim();
};

const isPrivateIpAddress = (ip = '') => {
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (!ip.startsWith('172.')) return false;
  const [, second = '0'] = ip.split('.');
  const octet = Number(second);
  return octet >= 16 && octet <= 31;
};

/**
 * Get private IP address of the server
 */
export function getPrivateIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (loopback) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

/**
 * Get client IP address from request
 */
export function getClientIP(req) {
  if (!req) return '127.0.0.1';
  const raw =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    req.ip ||
    '';
  const normalized = normalizeIp(raw);
  if (normalized === '::1' || !normalized) {
    return '127.0.0.1';
  }
  return normalized;
}

/**
 * Check if internet is connected by making a simple request
 */
export function checkInternetConnection() {
  return new Promise((resolve) => {
    const options = {
      hostname: 'www.google.com',
      port: 443,
      path: '/',
      method: 'HEAD',
      timeout: 5000,
    };

    const req = https.request(options, () => {
      resolve(true);
    });

    req.on('error', () => {
      resolve(false);
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });

    req.end();
  });
}

/**
 * Get public IP address using external service
 */
export function getPublicIP() {
  return new Promise((resolve) => {
    const options = {
      hostname: 'api.ipify.org',
      path: '/?format=json',
      method: 'GET',
      timeout: 5000,
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.ip || null);
        } catch {
          resolve(null);
        }
      });
    });

    req.on('error', () => {
      resolve(null);
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });

    req.end();
  });
}

/**
 * Get geolocation data from IP address using ip-api.com
 */
export function getGeolocationFromIP(ip) {
  return new Promise((resolve) => {
    if (!ip || ip === '127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
      resolve({ nation: '', area: '', city: '' });
      return;
    }

    const options = {
      hostname: 'ip-api.com',
      path: `/json/${ip}?fields=status,country,regionName,city`,
      method: 'GET',
      timeout: 5000,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.status === 'success') {
            resolve({
              nation: json.country || '',
              area: json.regionName || '',
              city: json.city || '',
            });
          } else {
            resolve({ nation: '', area: '', city: '' });
          }
        } catch {
          resolve({ nation: '', area: '', city: '' });
        }
      });
    });

    req.on('error', () => {
      resolve({ nation: '', area: '', city: '' });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ nation: '', area: '', city: '' });
    });

    req.end();
  });
}

/**
 * Get complete IP information including public IP, private IP, and geolocation
 */
export async function getCompleteIPInfo(req) {
  const clientIP = normalizeIp(getClientIP(req));
  const localInterfaceIp = getPrivateIP();
  const privateIP = isPrivateIpAddress(clientIP) && clientIP !== '127.0.0.1'
    ? clientIP
    : localInterfaceIp || '127.0.0.1';

  const defaultResponse = {
    ipAddress: privateIP,
    publicIP: '',
    privateIP,
    isConnected: false,
    nation: '',
    area: '',
    city: '',
  };

  const isConnected = await checkInternetConnection();
  defaultResponse.isConnected = isConnected;

  if (!isConnected) {
    return defaultResponse;
  }

  let publicIP = await getPublicIP();
  if (!publicIP && clientIP && !isPrivateIpAddress(clientIP)) {
    publicIP = clientIP;
  }

  if (publicIP) {
    const location = await getGeolocationFromIP(publicIP);
    return {
      ...defaultResponse,
      ipAddress: privateIP ? `${publicIP}/${privateIP}` : publicIP,
      publicIP,
      nation: location.nation || '',
      area: location.area || '',
      city: location.city || '',
    };
  }

  // Connected but unable to resolve public IP; fall back to private information
  return defaultResponse;
}

