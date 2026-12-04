import { useState } from "react";
import workflows from "./tool-workflows.json";
interface Workflow {
  title: string;
  summary: string;
  sample: {
    title: string;
    input: string;
    output: string;
    href?: string;
    action?: string;
  };
  steps: { heading: string; text: string }[];
  troubleshooting: { symptom: string; reason: string; action: string }[];
  references: { label: string; href: string }[];
}
export default function ToolWorkflow({ toolId }: { toolId: string }) {
  const workflow = (workflows as Record<string, Workflow>)[toolId];
  const [copyStatus, setCopyStatus] = useState("");
  if (!workflow) return null;
  async function copySample() {
    try {
      await navigator.clipboard.writeText(workflow.sample.input);
      setCopyStatus("Example copied.");
    } catch {
      setCopyStatus(
        "Copy is unavailable. Select and copy the example text below.",
      );
    }
  }
  return (
    <section
      className="worked-guide detailed-workflow"
      id="practical-workflow"
      aria-labelledby="workflow-title"
    >
      <p className="search-eyebrow">FROM INPUT TO A RESULT YOU CAN CHECK</p>
      <h3 id="workflow-title">{workflow.title}</h3>
      <p>{workflow.summary}</p>
      <p className="workflow-maintenance">
        Examples checked on <time dateTime="2026-12-04">4 December 2026</time>.{" "}
        <a href="https://github.com/pspcps/diffwise/blob/master/src/seo/tool-workflows.json">
          View the examples’ source
        </a>{" "}
        · <a href="/contact/">Report a correction</a>
      </p>
      <h4>{workflow.sample.title}</h4>
      <div className="worked-example-grid">
        <section>
          <h4>Input or setup</h4>
          <pre>{workflow.sample.input}</pre>
        </section>
        <section>
          <h4>Expected interpretation</h4>
          <pre>{workflow.sample.output}</pre>
        </section>
      </div>
      <div className="workflow-actions">
        <button type="button" onClick={() => void copySample()}>
          Copy example input
        </button>
        {workflow.sample.href && (
          <a href={workflow.sample.href}>{workflow.sample.action}</a>
        )}
      </div>
      <p role="status" aria-live="polite">
        {copyStatus}
      </p>
      {workflow.steps.map((step) => (
        <section key={step.heading}>
          <h4>{step.heading}</h4>
          <p>{step.text}</p>
        </section>
      ))}
      <h4>When the result is surprising</h4>
      <div
        className="workflow-table-scroll"
        role="region"
        aria-label="Troubleshooting steps"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">What you see</th>
              <th scope="col">What to check</th>
              <th scope="col">Next action</th>
            </tr>
          </thead>
          <tbody>
            {workflow.troubleshooting.map((row) => (
              <tr key={row.symptom}>
                <th scope="row">{row.symptom}</th>
                <td>{row.reason}</td>
                <td>{row.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4>Technical references</h4>
      <ul>
        {workflow.references.map((link) => (
          <li key={link.href}>
            <a href={link.href}>{link.label}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
