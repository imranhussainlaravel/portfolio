import "@once-ui-system/core/css/styles.css";
import "@once-ui-system/core/css/tokens.css";
import "@/resources/custom.css";

import classNames from "classnames";

import {
  Background,
  Column,
  Flex,
  Meta,
  opacity,
  RevealFx,
  SpacingToken,
} from "@once-ui-system/core";
import { Footer, Header, Providers, PersonSchema, ChatWidget, SiteShell } from "@/components";
import { baseURL, effects, fonts, style, dataStyle, home, person, social } from "@/resources";

import type { Metadata } from 'next';

export const metadata: Metadata = {
  metadataBase: new URL(baseURL),
  title: home.title,
  description: home.description,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Flex
      suppressHydrationWarning
      as="html"
      lang={person.locale ?? "en"}
      fillWidth
      className={classNames(
        fonts.heading.variable,
        fonts.body.variable,
        fonts.label.variable,
        fonts.code.variable,
      )}
    >
      <head>
        {/* Person entity, emitted site-wide with a stable @id so every page
            references one canonical entity instead of declaring its own. */}
        <PersonSchema />
        <script
          id="theme-init"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  const root = document.documentElement;
                  // First visit shows the configured theme (dark); a visitor's
                  // own toggle choice is saved and wins on later visits.
                  const defaultTheme = ${JSON.stringify(style.theme || "dark")};
                  
                  // Set defaults from config
                  const config = ${JSON.stringify({
                    brand: style.brand,
                    accent: style.accent,
                    neutral: style.neutral,
                    solid: style.solid,
                    "solid-style": style.solidStyle,
                    border: style.border,
                    surface: style.surface,
                    transition: style.transition,
                    scaling: style.scaling,
                    "viz-style": dataStyle.variant,
                  })};
                  
                  // Apply default values
                  Object.entries(config).forEach(([key, value]) => {
                    root.setAttribute('data-' + key, value);
                  });
                  
                  // Resolve theme
                  const resolveTheme = (themeValue) => {
                    if (!themeValue || themeValue === 'system') {
                      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                    }
                    return themeValue;
                  };
                  
                  // Apply saved theme
                  let savedTheme = localStorage.getItem('data-theme');
                  if (savedTheme !== 'light' && savedTheme !== 'dark') {
                    // Persist the default so the ThemeProvider does not fall back
                    // to the OS colour scheme after hydration.
                    savedTheme = resolveTheme(defaultTheme);
                    localStorage.setItem('data-theme', savedTheme);
                  }
                  root.setAttribute('data-theme', savedTheme);
                  
                  // Apply any saved style overrides
                  const styleKeys = Object.keys(config);
                  styleKeys.forEach(key => {
                    const value = localStorage.getItem('data-' + key);
                    if (value) {
                      root.setAttribute('data-' + key, value);
                    }
                  });
                } catch (e) {
                  console.error('Failed to initialize theme:', e);
                  document.documentElement.setAttribute('data-theme', 'dark');
                }
              })();
            `,
          }}
        />
      </head>
      <Providers>
        <Column
          as="body"
          suppressHydrationWarning
          background="page"
          fillWidth
          style={{ minHeight: "100vh" }}
          margin="0"
          padding="0"
          horizontal="center"
        >
          <RevealFx fill position="absolute">
            <Background
              mask={{
                x: effects.mask.x,
                y: effects.mask.y,
                radius: effects.mask.radius,
                cursor: effects.mask.cursor,
              }}
              gradient={{
                display: effects.gradient.display,
                opacity: effects.gradient.opacity as opacity,
                x: effects.gradient.x,
                y: effects.gradient.y,
                width: effects.gradient.width,
                height: effects.gradient.height,
                tilt: effects.gradient.tilt,
                colorStart: effects.gradient.colorStart,
                colorEnd: effects.gradient.colorEnd,
              }}
              dots={{
                display: effects.dots.display,
                opacity: effects.dots.opacity as opacity,
                size: effects.dots.size as SpacingToken,
                color: effects.dots.color,
              }}
              grid={{
                display: effects.grid.display,
                opacity: effects.grid.opacity as opacity,
                color: effects.grid.color,
                width: effects.grid.width,
                height: effects.grid.height,
              }}
              lines={{
                display: effects.lines.display,
                opacity: effects.lines.opacity as opacity,
                size: effects.lines.size as SpacingToken,
                thickness: effects.lines.thickness,
                angle: effects.lines.angle,
                color: effects.lines.color,
              }}
            />
          </RevealFx>
          {/* Ambient glow. Decorative only, so hidden from assistive tech.
              Sits before the content in the DOM so later position:relative
              siblings paint above it without needing a z-index fight. */}
          <div className="aurora-top" aria-hidden="true" />
          <div className="aurora-bg" aria-hidden="true" />
          {/* Keyboard users land here first: jumps past the sticky header nav */}
          <a href="#main-content" className="skip-link">
            Skip to main content
          </a>
          <SiteShell
            header={<Header />}
            footer={<Footer />}
            chat={
              <ChatWidget
                name={person.name}
                avatar={person.avatar}
                email={person.email}
                whatsappLink={
                  social.find((item) => item.icon === "whatsapp")?.link ?? `mailto:${person.email}`
                }
              />
            }
          >
            {children}
          </SiteShell>
        </Column>
      </Providers>
    </Flex>
  );
}
