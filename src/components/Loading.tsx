/** What is being read, in the shape of what will come: grey lines instead of an empty card. */
export default function Loading({ text, rows = 3, page = false, className = '' }: { text: string; rows?: number; /** A whole page: its band, then a card. */ page?: boolean; className?: string }) {
  const bar = 'waiting rounded-md bg-line';
  return (
    <div role="status" data-loading title={text} className={className}>
      <span className="sr-only">{text}</span>
      {page ? (
        <div aria-hidden="true" className="mx-auto flex max-w-page flex-col gap-6">
          <div className={`${bar} h-7 w-48`} /><div className={`${bar} h-[250px] rounded-2xl`} /><div className={`${bar} h-[180px] rounded-2xl`} />
        </div>
      ) : (
        <div aria-hidden="true" className="flex flex-col gap-3 py-1">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-6">
              <div className={`${bar} h-3.5`} style={{ width: `${[46, 58, 38, 52][i % 4]}%`, animationDelay: `${i * 90}ms` }} /><div className={`${bar} h-3.5 w-16`} style={{ animationDelay: `${i * 90}ms` }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
