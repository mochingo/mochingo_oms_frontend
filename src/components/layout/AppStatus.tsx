import { Download, RefreshCw, Share, SquarePlus, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { Modal } from '@/components/ui/feedback';
import { install, isApple, isInstalled, update, useOnline, usePwa } from '@/lib/pwa';

/** Above every page: no connection, or a new version. */
export const AppStatus = () => {
  const online = useOnline();
  const waiting = usePwa((s) => s.waiting);
  if (!online) return <div role="status" className="flex items-center justify-center gap-2.5 bg-warn-bg px-4 py-2.5 text-sm text-warn"><WifiOff className="size-4 shrink-0" aria-hidden /><span><strong>No internet.</strong> You can look at what is open, but nothing can be saved.</span></div>;
  if (!waiting) return null;
  return <div role="status" className="flex items-center justify-center gap-3 bg-info-bg px-4 py-1.5 text-sm text-info"><span>A new version of the app is ready.</span><Button size="sm" onClick={update}><RefreshCw className="size-3.5" />Update</Button></div>;
};

/** Offers the app for the home screen. Hidden where it is installed already or cannot be. */
export const InstallApp = ({ className }: { className: string }) => {
  const ready = usePwa((s) => s.install !== null);
  const [help, setHelp] = useState(false);
  if (isInstalled() || (!ready && !isApple())) return null;
  return (
    <>
      <button type="button" className={className} onClick={(e) => { if (ready) void install(); else { e.stopPropagation(); setHelp(true); } }}><Download className="size-4 shrink-0 opacity-70" aria-hidden />Install app</button>
      {help && (
        <Modal title="Install on iPhone or iPad" size="sm" onClose={() => setHelp(false)} footer={<Button onClick={() => setHelp(false)}>OK</Button>}>
          <ol className="space-y-4">
            <li className="flex gap-3"><Share className="mt-0.5 size-5 shrink-0" aria-hidden /><span>Tap the <strong>Share</strong> button of the browser.</span></li>
            <li className="flex gap-3"><SquarePlus className="mt-0.5 size-5 shrink-0" aria-hidden /><span>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span></li>
          </ol>
          <p className="text-muted">Open it from the home screen and sign in once more.</p>
        </Modal>
      )}
    </>
  );
};
