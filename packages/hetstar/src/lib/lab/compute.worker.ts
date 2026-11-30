import { createJobRunner, type FromWorker, type ToWorker } from "./compute-jobs";

// The compute worker: the thread the costly work runs on, so that the viewer keeps turning
// and answering while a model's RSCC or Q-score is worked out, or while an entry's maps are
// transformed and carved. All it does is in compute-jobs.ts; this file is the message loop
// around it. Started by compute-worker.ts.

// (typed by hand: the package compiles against the DOM library, which does not describe a
// worker's own global scope)
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage(message: FromWorker, transfer?: Transferable[]): void;
};

const runner = createJobRunner();

scope.onmessage = (event) => {
  const message = event.data;
  if (message.type === "hold") {
    runner.hold(message.id, message.value);
    return;
  }
  const { job } = message;
  runner.run(message.task).then(
    ({ result, transfer }) => scope.postMessage({ job, ok: true, result }, transfer),
    (e) => scope.postMessage({ job, ok: false, error: e instanceof Error ? e.message : String(e) }),
  );
};
