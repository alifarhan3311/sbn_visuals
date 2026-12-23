const paths = {
  play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', reel: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3 6v8l6-4z',
  photo: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm1 13h14l-4.5-6-3.5 4.500-2.500-3zM8 7a1.700 1.700 0 1 0 0 3.400A1.700 1.700 0 0 0 8 7z',
  tag: 'M3 3h9l9 9-9 9-9-9zm4.500 3a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z', chat: 'M12 3a9 9 0 0 0-7.700 13.600L3 21l4.500-1.200A9 9 0 1 0 12 3z',
  heart: 'M12 21S3 15.500 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.500-9 12-9 12z', left: 'M15 4 7 12l8 8 1.800-1.800L10.600 12l6.200-6.200z', right: 'm9 4-1.800 1.800L13.400 12l-6.200 6.200L9 20l8-8z',
  mute: 'M4 9v6h4l5 5V4L8 9zM15.500 9.500l5 5M20.500 9.500l-5 5', sound: 'M4 9v6h4l5 5V4L8 9zM16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12',
} as const
export type IconName = keyof typeof paths

export const Icon = ({ name, className = 'size-5' }: { name: IconName; className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" strokeWidth={name === 'mute' || name === 'sound' ? 2 : 0} stroke="currentColor" className={className}><path d={paths[name]} /></svg>
)
