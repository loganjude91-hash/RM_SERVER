import geoip from 'geoip-lite';
import os from 'os';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const normalizeIpAddress = (value = '') => {
  if (!value) return '';
  const raw = Array.isArray(value) ? value[0] : value;
  return raw.replace('::ffff:', '').split(',')[0].trim();
};

const isPrivateIp = (ip) =>
  ip === '127.0.0.1' ||
  ip === '::1' ||
  ip.startsWith('10.') ||
  ip.startsWith('192.168.') ||
  ip.startsWith('172.');

const getLocalNetworkIp = () => {
  const interfaces = os.networkInterfaces();
  for (const net of Object.values(interfaces)) {
    if (!net) continue;
    for (const detail of net) {
      if (
        detail &&
        detail.family === 'IPv4' &&
        !detail.internal &&
        detail.address
      ) {
        return detail.address;
      }
    }
  }
  return '';
};

export const extractClientIp = (req) => {
  if (!req) return '';
  
  let publicIp = '';
  let privateIp = '';
  
  const forwarded = req.headers?.['x-forwarded-for'];
  if (forwarded) {
    const ips = forwarded
      .split(',')
      .map((ip) => normalizeIpAddress(ip.trim()))
      .filter(Boolean);
    if (ips.length) {
      publicIp = ips[0];
    }
  }
  
  const reqIp =
    req.ip ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    '';
  if (reqIp) {
    let normalized = normalizeIpAddress(reqIp);
    if (normalized === '::1') normalized = '127.0.0.1';
    if (isPrivateIp(normalized)) {
      privateIp = normalized;
    } else if (!publicIp) {
      publicIp = normalized;
    }
  }
  
  if (!publicIp && (!privateIp || privateIp === '127.0.0.1')) {
    const localIp = getLocalNetworkIp();
    if (localIp) privateIp = localIp;
  }
  
  if (publicIp && privateIp && publicIp !== privateIp) {
    return `${publicIp}/${privateIp}`;
  }
  
  return publicIp || privateIp || '';
};

export const resolveLocationFromIpAndPhone = (ipAddress = '', phoneNumber = '') => {
  const location = {
    nation: '',
    area: '',
    city: '',
  };

  // Extract public IP (before /) for geo lookup
  const ipForGeo = ipAddress.includes('/') ? ipAddress.split('/')[0] : ipAddress;
  const normalizedIp = normalizeIpAddress(ipForGeo);

  // Skip geo lookup for localhost/private IPs
  if (normalizedIp && !isPrivateIp(normalizedIp)) {
    const geo = geoip.lookup(normalizedIp);
    if (geo) {
      location.nation = geo.country || location.nation;
      location.area = geo.region || location.area;
      location.city = geo.city || location.city;
    }
  }

  if ((!location.nation || !location.area) && phoneNumber) {
    try {
      const parsed = parsePhoneNumberFromString(phoneNumber);
      if (parsed) {
        location.nation = location.nation || parsed.country || '';
        if (!location.area && parsed.countryCallingCode) {
          location.area = `+${parsed.countryCallingCode}`;
        }
        if (!location.city && parsed.nationalNumber) {
          location.city = parsed.nationalNumber.slice(0, 4);
        }
      }
    } catch {
      // swallow parse errors, fallback to defaults
    }
  }

  if (!location.city && location.area) {
    location.city = location.area;
  }

  return location;
};


