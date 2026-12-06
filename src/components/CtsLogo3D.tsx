import React from 'react';
import ctsLogo3dImg from '../assets/images/cts_logo_3d_1796572393547.jpg';

export const CTS_LOGO_3D_SRC = ctsLogo3dImg;

interface CtsLogo3DProps {
  className?: string;
  shape?: 'rounded-lg' | 'rounded-xl' | 'rounded-2xl' | 'circle';
  ringClassName?: string;
  alt?: string;
  title?: string;
  paddingClassName?: string;
}

/**
 * Photorealistic 3D CTS corporate emblem framed in a raised, glossy ceramic bevel plaque.
 */
export const CtsLogo3D: React.FC<CtsLogo3DProps> = ({
  className = 'w-12 h-12 sm:w-14 sm:h-14',
  shape = 'rounded-xl',
  ringClassName = '',
  alt = 'CTS 3D Company Logo',
  title = 'CTS Company Logo',
  paddingClassName = 'p-1'
}) => {
  const shapeClass =
    shape === 'circle'
      ? 'rounded-full'
      : shape === 'rounded-2xl'
      ? 'rounded-2xl'
      : shape === 'rounded-lg'
      ? 'rounded-lg'
      : 'rounded-xl';

  return (
    <div
      title={title}
      className={`relative overflow-hidden bg-gradient-to-b from-white via-white to-slate-100 border border-white/90 ${shapeClass} ${paddingClassName} ${className} ${ringClassName} flex items-center justify-center shrink-0 shadow-[0_7px_16px_rgba(15,23,42,0.32),0_3px_0_rgba(203,213,225,0.92),inset_0_1px_1.5px_rgba(255,255,255,1)] transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.04]`}
    >
      {/* Subtle 3D glossy glass top highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/55 via-white/15 to-transparent z-10"
      />
      <img
        src={ctsLogo3dImg}
        alt={alt}
        referrerPolicy="no-referrer"
        className="relative z-0 w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.18)]"
      />
    </div>
  );
};
