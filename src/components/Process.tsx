import type { IconType } from "react-icons";
import {
  HiOutlineBeaker,
  HiOutlineCircleStack,
  HiOutlineClipboardDocumentList,
  HiOutlineRocketLaunch,
} from "react-icons/hi2";
import styles from "./Process.module.scss";

type Step = {
  icon: IconType;
  title: string;
  text: string;
  tools: string[];
};

const steps: Step[] = [
  {
    icon: HiOutlineClipboardDocumentList,
    title: "Understand",
    text: "Turn the business requirement into concrete flows, edge cases and acceptance criteria before any code.",
    tools: ["User flows", "API contract", "Edge cases"],
  },
  {
    icon: HiOutlineCircleStack,
    title: "Design the data & API",
    text: "Schema, indexes and relationships first; then versioned REST endpoints with validation and auth rules.",
    tools: ["MySQL schema", "Indexes", "OpenAPI-style routes"],
  },
  {
    icon: HiOutlineBeaker,
    title: "Build with tests",
    text: "Feature tests around every endpoint and webhook, static analysis on every commit, formatting enforced.",
    tools: ["PHPUnit", "PHPStan", "Laravel Pint"],
  },
  {
    icon: HiOutlineRocketLaunch,
    title: "Ship & monitor",
    text: "Dockerised, deployed through CI, with queues, logs and failed-job alerts watched after release.",
    tools: ["Docker", "GitHub Actions", "Horizon · logs"],
  },
];

/** Four steps, one line of real tooling under each. Shows process, not just output. */
export const Process = () => (
  <ol className={styles.steps}>
    {steps.map((step, i) => {
      const Icon = step.icon;
      return (
        <li key={step.title} className={styles.step}>
          <div className={styles.marker}>
            <span className={styles.index}>{String(i + 1).padStart(2, "0")}</span>
            <span className={styles.iconWrap} aria-hidden="true">
              <Icon />
            </span>
          </div>
          <h3 className={styles.title}>{step.title}</h3>
          <p className={styles.text}>{step.text}</p>
          <ul className={styles.tools} aria-label="Tools">
            {step.tools.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
        </li>
      );
    })}
  </ol>
);
