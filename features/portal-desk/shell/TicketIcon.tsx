/** 邀请码：一张撕得下来的票。图标库里没有，按它的线宽和双色画法补一个。 */
export function TicketIcon({ size = 16 }: { size?: number }) {
  return (
    <svg className="sn-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path
        className="sn-ic-d"
        d="M4.5 5h15A2.5 2.5 0 0 1 22 7.5V9a3 3 0 0 0 0 6v1.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 16.5V15a3 3 0 0 0 0-6V7.5A2.5 2.5 0 0 1 4.5 5Z"
      />
      <path d="M14.5 8.5v1.2M14.5 11.4v1.2M14.5 14.3v1.2" />
    </svg>
  );
}
