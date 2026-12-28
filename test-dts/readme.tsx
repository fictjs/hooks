import { render } from 'fict';
import { useCounter, usePrevious } from '@fictjs/hooks';

function CounterExample() {
  const { count, inc } = useCounter(0);
  const previous = usePrevious(() => count());

  return (
    <button
      onClick={() => inc()}
      textContent={`Count ${count()} | Previous ${previous() ?? 'none'}`}
    />
  );
}

render(() => <CounterExample />, document.getElementById('app')!);

import type { FictNode } from 'fict';

export function Readouts(): FictNode {
  const counter = useCounter();
  const { count: current } = counter;
  return (
    <span>
      {counter.count()} / {current()}
    </span>
  );
}
