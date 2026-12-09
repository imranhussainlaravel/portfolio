import {
  Avatar,
  Button,
  Column,
  Heading,
  Icon,
  IconButton,
  Media,
  Tag,
  Text,
  Meta,
  Row,
} from "@once-ui-system/core";
import { JsonLd } from "@/components";
import { baseURL, about, person, social } from "@/resources";
import { SmartLink } from "@once-ui-system/core";
import TableOfContents from "@/components/about/TableOfContents";
import { AboutMotion } from "@/components/about/AboutMotion";
import styles from "@/components/about/about.module.scss";
import React from "react";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const title = "About Imran Hussain | Software Engineer, Laravel & PHP, Lahore";
  const description =
    "Imran Hussain is a Laravel and PHP software engineer in Lahore with 3+ years at Applicon Soft: SaaS backends, REST APIs, Stripe Connect, React and Next.js.";
  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: "https://imranhussainportfolio.com/about",
    },
    openGraph: {
      title,
      description,
      url: "https://imranhussainportfolio.com/about",
      type: "profile",
      images: [
        {
          url: `/api/og/generate?title=${encodeURIComponent(title)}`,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/api/og/generate?title=${encodeURIComponent(title)}`],
    },
  };
}

export default function About() {
  const structure = [
    {
      title: about.intro.title,
      display: about.intro.display,
      items: [],
    },
    {
      title: about.work.title,
      display: about.work.display,
      items: about.work.experiences.map((experience) => experience.company),
    },
    {
      title: about.studies.title,
      display: about.studies.display,
      items: about.studies.institutions.map((institution) => institution.name),
    },
    {
      title: about.technical.title,
      display: about.technical.display,
      items: about.technical.skills.map((skill) => skill.title),
    },
  ];
  return (
    <Column maxWidth="m" className={styles.root} data-about-root>
      <AboutMotion />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          mainEntity: { "@id": `${baseURL}/#person` },
        }}
      />
      {about.tableOfContent.display && (
        <TableOfContents structure={structure} about={about} />
      )}
      <Row fillWidth s={{ direction: "column"}} horizontal="center">
        {about.avatar.display && (
          <Column
            className={styles.avatar}
            top="64"
            fitHeight
            position="sticky"
            s={{ position: "relative", style: { top: "auto" } }}
            xs={{ style: { top: "auto" } }}
            minWidth="160"
            paddingX="l"
            paddingBottom="xl"
            gap="m"
            flex={3}
            horizontal="center"
          >
            <div className={styles.portrait}>
              <div className={styles.portraitInner}>
                <Avatar src={person.avatar} size="xl" />
              </div>
            </div>
            <span className={styles.available}>
              <span className={styles.pulse} aria-hidden="true" />
              Available for new projects
            </span>
            {person.languages && person.languages.length > 0 && (
              <Row wrap gap="8" horizontal="center">
                {person.languages.map((language, index) => (
                  <span key={index} className={styles.tag}>
                    <Tag size="l">{language}</Tag>
                  </span>
                ))}
              </Row>
            )}
          </Column>
        )}
        <Column className={styles.blockAlign} flex={9} maxWidth={40}>
          <Column
            id={about.intro.title}
            fillWidth
            minHeight="160"
            vertical="center"
            marginBottom="32"
          >
            {about.calendar.display && (
              <Row
                fitWidth
                border="brand-alpha-medium"
                background="brand-alpha-weak"
                radius="full"
                padding="4"
                gap="8"
                marginBottom="m"
                vertical="center"
                className={styles.blockAlign}
                style={{
                  backdropFilter: "blur(var(--static-space-1))",
                }}
              >
                <Icon paddingLeft="12" name="calendar" onBackground="brand-weak" />
                <Row paddingX="8">Schedule a call</Row>
                <IconButton
                  href={about.calendar.link}
                  data-border="rounded"
                  variant="secondary"
                  icon="chevronRight"
                />
              </Row>
            )}
            <Heading as="h1" className={styles.textAlign} variant="display-strong-xl">
              {person.name}
            </Heading>
            <Text
              className={styles.textAlign}
              variant="display-default-xs"
              onBackground="neutral-weak"
            >
              Full-Stack Engineer &middot; Laravel &amp; PHP Backend Specialist
            </Text>
            {social.length > 0 && (
              <Row
                className={styles.blockAlign}
                paddingTop="20"
                paddingBottom="8"
                gap="8"
                wrap
                horizontal="center"
                fitWidth
                data-border="rounded"
              >
                {social
                      .filter((item) => item.essential)
                      .map(
                  (item) =>
                    item.link && (
                      <React.Fragment key={item.name}>
                        <Row s={{ hide: true }}>
                          <Button
                            key={item.name}
                            href={item.link}
                            prefixIcon={item.icon}
                            label={item.name}
                            size="s"
                            weight="default"
                            variant="secondary"
                          />
                        </Row>
                        <Row hide s={{ hide: false }}>
                          <IconButton
                            size="l"
                            key={`${item.name}-icon`}
                            href={item.link}
                            icon={item.icon}
                            variant="secondary"
                          />
                        </Row>
                      </React.Fragment>
                    ),
                )}
              </Row>
            )}
            {about.resume?.display && (
              <Row className={styles.blockAlign} paddingTop="8" horizontal="center" fitWidth>
                <Button
                  href={about.resume.link}
                  download={about.resume.filename ?? true}
                  prefixIcon="document"
                  size="s"
                  weight="strong"
                  variant="primary"
                >
                  {about.resume.label ?? "Download CV"}
                </Button>
              </Row>
            )}
          </Column>

          {about.intro.display && (
            <div data-reveal>
              <Column textVariant="body-default-l" fillWidth gap="m" marginBottom="xl">
                {about.intro.description}
                <Row gap="16" paddingTop="16" wrap>
                  <SmartLink href="/blog">Read my Laravel articles</SmartLink>
                  <Text onBackground="neutral-weak">•</Text>
                  <SmartLink href="/work">See my Laravel case studies</SmartLink>
                </Row>
              </Column>
            </div>
          )}

          {about.work.display && (
            <>
              <div data-reveal>
                <Heading as="h2" id={about.work.title} variant="display-strong-s" marginBottom="m">
                  {about.work.title}
                </Heading>
              </div>
              <Column fillWidth gap="l" marginBottom="40" className={styles.timeline}>
                {about.work.experiences.map((experience, index) => (
                  <Column
                    key={`${experience.company}-${experience.role}-${index}`}
                    fillWidth
                    className={styles.entry}
                    data-reveal
                  >
                    <Row fillWidth horizontal="between" vertical="end" marginBottom="4" wrap gap="8">
                      <Text id={experience.company} variant="heading-strong-l">
                        {experience.company}
                      </Text>
                      <Text variant="heading-default-xs" onBackground="neutral-weak">
                        {experience.timeframe}
                      </Text>
                    </Row>
                    <Text variant="body-default-s" onBackground="brand-weak" marginBottom="m">
                      {experience.role}
                    </Text>
                    <Column as="ul" gap="16">
                      {experience.achievements.map(
                        (achievement: React.ReactNode, index: number) => (
                          <Text
                            as="li"
                            variant="body-default-m"
                            key={`${experience.company}-${index}`}
                          >
                            {achievement}
                          </Text>
                        ),
                      )}
                    </Column>
                    {experience.images && experience.images.length > 0 && (
                      <Row fillWidth paddingTop="m" gap="12" wrap>
                        {experience.images.map((image, index) => (
                          <Row
                            key={index}
                            border="neutral-medium"
                            radius="m"
                            minWidth={image.width}
                            height={image.height}
                            className={styles.shot}
                          >
                            <Media
                              enlarge
                              radius="m"
                              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                              alt={image.alt}
                              src={image.src}
                            />
                          </Row>
                        ))}
                      </Row>
                    )}
                  </Column>
                ))}
              </Column>
            </>
          )}

          {about.studies.display && (
            <>
              <div data-reveal>
                <Heading as="h2" id={about.studies.title} variant="display-strong-s" marginBottom="m">
                  {about.studies.title}
                </Heading>
              </div>
              <Column fillWidth gap="l" marginBottom="40" className={styles.timeline}>
                {about.studies.institutions.map((institution, index) => (
                  <Column
                    key={`${institution.name}-${index}`}
                    fillWidth
                    gap="4"
                    className={styles.entry}
                    data-reveal
                  >
                    <Text id={institution.name} variant="heading-strong-l">
                      {institution.name}
                    </Text>
                    <Text variant="heading-default-xs" onBackground="neutral-weak">
                      {institution.description}
                    </Text>
                  </Column>
                ))}
              </Column>
            </>
          )}

          {about.technical.display && (
            <>
              <div data-reveal>
                <Heading
                  as="h2"
                  id={about.technical.title}
                  variant="display-strong-s"
                  marginBottom="40"
                >
                  {about.technical.title}
                </Heading>
              </div>
              <Column fillWidth gap="l">
                {about.technical.skills.map((skill, index) => (
                  <Column key={`${skill.title}-${index}`} fillWidth gap="4" data-reveal>
                    <Text id={skill.title} variant="heading-strong-l">
                      {skill.title}
                    </Text>
                    <Text variant="body-default-m" onBackground="neutral-weak">
                      {skill.description}
                    </Text>
                    {skill.tags && skill.tags.length > 0 && (
                      <Row wrap gap="8" paddingTop="8">
                        {skill.tags.map((tag, tagIndex) => (
                          <span
                            key={`${skill.title}-${tagIndex}`}
                            className={styles.tag}
                            data-reveal
                            style={{ "--i": tagIndex % 8 } as React.CSSProperties}
                          >
                            <Tag size="l" prefixIcon={tag.icon}>
                              {tag.name}
                            </Tag>
                          </span>
                        ))}
                      </Row>
                    )}
                    {skill.images && skill.images.length > 0 && (
                      <Row fillWidth paddingTop="m" gap="12" wrap>
                        {skill.images.map((image, index) => (
                          <Row
                            key={index}
                            border="neutral-medium"
                            radius="m"
                            minWidth={image.width}
                            height={image.height}
                            className={styles.shot}
                          >
                            <Media
                              enlarge
                              radius="m"
                              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                              alt={image.alt}
                              src={image.src}
                            />
                          </Row>
                        ))}
                      </Row>
                    )}
                  </Column>
                ))}
              </Column>
            </>
          )}
        </Column>
      </Row>
    </Column>
  );
}