import { useState } from 'react';
import { createProject, type Project, type Rational } from '@ove/shared-types';
import { adapter } from '../state/session';
import { Button, Dialog, NumberInput, Select } from '../ui/controls';

export const SIZES = [['1920x1080', '16:9 landscape'], ['1080x1920', '9:16 vertical'], ['1080x1080', '1:1 square'], ['1080x1350', '4:5 portrait'], ['1440x1080', '4:3 classic'], ['2560x1080', '21:9 wide'], ['3840x2160', '16:9 4K'], ['custom', 'Custom size']] as const;
export const RATES = [['24/1', '24'], ['24000/1001', '23.976'], ['25/1', '25'], ['30/1', '30'], ['30000/1001', '29.97'], ['50/1', '50'], ['60/1', '60'], ['60000/1001', '59.94']] as const;
export const toRate = (s: string): Rational => { const [num, den] = s.split('/').map(Number); return { num: num!, den: den! }; };

export function NewProject({ onClose, onCreate }: { onClose(): void; onCreate(p: Project): void }) {
  const [name, setName] = useState('Untitled project');
  const [size, setSize] = useState<string>('1920x1080');
  const [w, setW] = useState(1920), [h, setH] = useState(1080);
  const [fps, setFps] = useState<string>('30/1');
  const [folder, setFolder] = useState<string | null>(null);
  const submit = () => { const [a, b] = size === 'custom' ? [w, h] : size.split('x').map(Number); onCreate(createProject(name.trim() || 'Untitled project', { width: a!, height: b!, fps: toRate(fps) })); };
  return (
    <Dialog title="New project" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-2">
        <div className="grid grid-cols-[6rem_1fr] items-center gap-2"><label htmlFor="np-name" className="text-dim">Name</label><input id="np-name" autoFocus maxLength={200} value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} className="h-8 rounded-md bg-bg px-2.5" /></div>
        <Select label="Frame size" value={size} options={SIZES} onChange={setSize} />
        {size === 'custom' && <div className="flex items-center gap-2 pl-[6.5rem]"><NumberInput label="Width" value={w} min={16} max={7680} onChange={(v) => setW(Math.round(v / 2) * 2)} />×<NumberInput label="Height" value={h} min={16} max={7680} onChange={(v) => setH(Math.round(v / 2) * 2)} /></div>}
        <Select label="Frame rate" value={fps} options={RATES} onChange={setFps} />
        {adapter().chooseProjectFolder && <div className="grid grid-cols-[6rem_1fr] items-center gap-2"><span className="text-dim">Folder</span><Button onClick={async () => setFolder(await adapter().chooseProjectFolder!())}><span className="truncate">{folder ?? 'Default folder'}</span></Button></div>}
        <div className="mt-4 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Create project</Button></div>
      </form>
    </Dialog>
  );
}
