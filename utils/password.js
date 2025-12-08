import crypto from 'crypto';

const ALGORITHM = 'aes-256-ctr';
const PASSWORD_SECRET = process.env.PASSWORD_SECRET || 'default_password_secret_key_123456';
const KEY = crypto.createHash('sha256').update(PASSWORD_SECRET).digest();
const IV_LENGTH = 16;

export const hashPassword = (password = '') =>
  crypto.createHash('sha256').update(password).digest('hex');

export const encryptPassword = (password = '') => {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
};

export const decryptPassword = (encrypted = '') => {
  try {
    if (!encrypted) return '';
    const [ivHex, dataHex] = encrypted.split(':');
    if (!ivHex || !dataHex) return '';
    const iv = Buffer.from(ivHex, 'hex');
    const encryptedBuffer = Buffer.from(dataHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (error) {
    console.error('Error decrypting password:', error.message);
    return '';
  }
};

export const applyPassword = (target, password = '') => {
  if (!target) return;
  target.password_hash = hashPassword(password);
  target.password_encrypted = encryptPassword(password);
  target.password_plain = '';
};

export const comparePassword = (target, password = '') => {
  if (!target || !password) return false;
  return decryptPassword(target.password_encrypted) === password;
};

