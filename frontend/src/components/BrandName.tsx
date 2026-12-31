'use client';

import { useLanguage } from './LanguageContext';

/** The product name in the chosen language. */
export default function BrandName({ className = '' }: { className?: string }) {
  const { language } = useLanguage();
  return <span className={className}>{language === 'hi' ? 'सत्य KYC' : 'Satya KYC'}</span>;
}
