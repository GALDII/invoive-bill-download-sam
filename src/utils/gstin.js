// Shared by the browser and the API server
export const STATES = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'],
  ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'],
  ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'],
  ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'],
  ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
  ['97', 'Other Territory'],
].map(([code, name]) => ({ code, name }));

export const findStateByCode = (code) => STATES.find(s => s.code === String(code || '').trim().padStart(2, '0'));

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The 15th character of a GSTIN is calculated from the first 14, which is what catches typos. */
const checkCharacter = (gstin) => {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
};

export const normalizeGSTIN = (value) => String(value || '').toUpperCase().replace(/\s/g, '');

/** Returns an error message, or '' when the GSTIN is valid. */
export const getGSTINError = (gstin) => {
  if (gstin.length !== 15) return `GSTIN has 15 characters; this has ${gstin.length}`;
  if (!/^[0-9]{2}[0-9A-Z]{13}$/.test(gstin)) return 'GSTIN starts with 2 digits, then letters and digits only';
  if (!findStateByCode(gstin.slice(0, 2))) return `GSTIN starts with ${gstin.slice(0, 2)}, which is not a state code`;
  if (checkCharacter(gstin) !== gstin[14]) return 'GSTIN has a typo: its check character does not match';
  return '';
};

/** Apply a typed GSTIN to a party, filling in the state once the GSTIN is valid. */
export const applyGSTIN = (party, value) => {
  const gstin = normalizeGSTIN(value);
  const next = { ...party, gstin };
  if (!getGSTINError(gstin)) {
    const state = findStateByCode(gstin.slice(0, 2));
    next.state = state.name;
    next.stateCode = state.code;
  }
  return next;
};
