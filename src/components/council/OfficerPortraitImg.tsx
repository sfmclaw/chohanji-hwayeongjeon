import React, { useState } from 'react';

interface OfficerPortraitImgProps {
  src: string;
  alt: string;
  className?: string;
}

/**
 * 네트워크 지연·차단 시에도 깨진 아이콘 대신 금장 한자·이니셜 문장을 표시하는 안전한 초상 컴포넌트
 */
export const OfficerPortraitImg: React.FC<OfficerPortraitImgProps> = ({ src, alt, className }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className={`portrait-fallback ${className ?? ''}`} aria-label={alt}>
        {alt.slice(0, 2)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
};
