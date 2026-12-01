'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function PosIndexPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/pos/dashboard');
  }, [router]);
  return null;
}
