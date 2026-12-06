import maribumiLogoWhite from '../assets/images/maribumi_logo_white_1796294210794.jpg';
import fiberhomeLogoWhite from '../assets/images/fiberhome_logo_white_1796294212398.jpg';

export interface ContractorLogoMeta {
  src: string;
  imgClass: string;
}

export const CONTRACTOR_PORTAL_LOGOS: Record<string, ContractorLogoMeta> = {
  maribumi: {
    src: maribumiLogoWhite,
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  fiberhome: {
    src: fiberhomeLogoWhite,
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  'seri pancar': {
    src: '/assets/aistudio/seri_pancar_logo_8a27ae5d.png',
    imgClass: 'w-full h-full object-cover scale-[1.12]'
  },
  huawei: {
    src: '/assets/aistudio/f5a67e1f-caf9-4b91-88e0-9ff2be3a24d2_29639d5b.webp',
    imgClass: 'w-full h-full object-cover scale-[1.11]'
  },
  redhoway: {
    src: '/assets/aistudio/rw_07d05f61.webp',
    imgClass: 'w-full h-full object-cover scale-[1.07]'
  }
};

export function getContractorLogo(contractorName?: string): ContractorLogoMeta | undefined {
  if (!contractorName) return undefined;
  return CONTRACTOR_PORTAL_LOGOS[contractorName.trim().toLowerCase()];
}

export function getContractorInitials(contractorName?: string): string {
  if (!contractorName) return 'CT';
  const words = contractorName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
