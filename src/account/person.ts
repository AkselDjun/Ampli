export interface Person {
  id: string;
  email: string;
  name: string;
  phone: string;
}

interface Source {
  uid: string;
  email: string | null;
  displayName: string | null;
  phoneNumber: string | null;
  providerData: { providerId: string; displayName: string | null; phoneNumber: string | null }[];
}

const surnameFirst = (name: string): string => {
  const w = name.trim().split(/\s+/);
  return w.length === 2 ? w[1] + ' ' + w[0] : w.join(' ');
};

export const personOf = (u: Source): Person => {
  const google = u.providerData.find(p => p.providerId === 'google.com')?.displayName;
  const name = u.displayName || google || '';
  return {
    id: u.uid,
    email: u.email ?? '',
    name: google && name === google ? surnameFirst(name) : name.trim(),
    phone: u.phoneNumber || u.providerData.find(p => p.phoneNumber)?.phoneNumber || ''
  };
};
