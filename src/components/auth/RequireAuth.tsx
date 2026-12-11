import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useFirebase } from '../../contexts/FirebaseContext';
import { BrandLogo } from '../ui';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { authReady, isFirebaseSession } = useFirebase();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F5F2] dark:bg-[#141514] text-[#191919] dark:text-[#F5F5F2] flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <BrandLogo />
          <div className="flex items-center gap-2 text-xs text-[#777C78] dark:text-[#9EA39E]">
            <ShieldCheck className="w-4 h-4 text-[#982D35]" />
            <span>Verifying your Neuvo Haus identity...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!isFirebaseSession) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
