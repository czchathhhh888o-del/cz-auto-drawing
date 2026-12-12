import React, { useState } from 'react';

interface AvatarProps {
  name: string;
  color: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  ring?: 'none' | 'unseen' | 'seen';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CZ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  color,
  avatarUrl,
  size = 'md',
  online = false,
  ring = 'none',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(avatarUrl) && !imgFailed;

  const wrapperClass =
    ring === 'unseen'
      ? 'p-[2.5px] rounded-full bg-gradient-to-tr from-[#9A6F07] via-[#D4AF37] to-[#F3D578] shadow-xs'
      : ring === 'seen'
        ? 'p-[2px] rounded-full bg-neutral-300 dark:bg-neutral-700'
        : '';

  return (
    <div className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]}`}>
      <div className={`w-full h-full rounded-full ${wrapperClass}`}>
        <div
          className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center font-semibold text-[#FFF8E1] select-none shadow-xs ${
            ring !== 'none' ? 'ring-2 ring-white dark:ring-[#101014]' : ''
          }`}
          style={{
            background: `linear-gradient(145deg, #121216 0%, ${color || '#7C5808'} 145%)`,
          }}
        >
          {showImage ? (
            <img
              src={avatarUrl}
              alt={name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{getInitials(name)}</span>
          )}
        </div>
      </div>
      {online && (
        <span
          title="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#22C55E] border-2 border-white dark:border-[#101014] shadow-xs"
        />
      )}
    </div>
  );
};
