import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';

interface RouteSeoConfig {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType: 'website' | 'article';
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

function upsertHreflang(hreflang: string, href: string) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hreflang}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = hreflang;
    document.head.appendChild(link);
  }
  link.href = href;
}

function upsertStructuredData(payload: Record<string, unknown>) {
  if (typeof document === 'undefined') return;
  let script = document.getElementById('smm-structured-data') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'smm-structured-data';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

const GLOBAL_SEO_TITLE = 'GhouriSMM — Global Cheap SMM Panel for USA, UK & Worldwide';
const GLOBAL_SEO_DESCRIPTION =
  'GhouriSMM is the best SMM panel for USA, UK & worldwide growth. Buy Instagram followers, TikTok views & YouTube subscribers at cheap wholesale rates.';
const GLOBAL_SEO_KEYWORDS =
  'GhouriSMM, global SMM panel, cheap SMM panel, best SMM panel USA UK, buy Instagram followers, TikTok views, YouTube subscribers, wholesale SMM panel';

const LEGACY_TITLES = new Set([
  'GhouriSmm — Next-Gen SMM & Reseller Growth Panel',
  'SocialPulse — Next-Gen SMM & Reseller Growth Panel',
]);
const LEGACY_DESCRIPTIONS = new Set([
  'Enterprise-grade social media marketing panel with wholesale pricing, instant API fulfillment, real-time analytics, and automated refill protection.',
  'Scale social growth with GhouriSmm. Automated wholesale SMM services, transparent rates, real-time tracking, and API v2 fulfillment.',
]);
const EXCLUDED_SEO_REGEX = /\b(pakistan|jazzcash|easypaisa|sadapay|raast)\b/i;

const GLOBAL_FAQ_ITEMS = [
  {
    question: 'What is GhouriSMM?',
    answer:
      'GhouriSMM is a global cheap SMM panel built for creators, agencies, and resellers in the USA, UK, and worldwide to manage social media marketing campaigns in one dashboard.',
  },
  {
    question: 'Which social media services can I buy on GhouriSMM?',
    answer:
      'You can buy Instagram followers, likes, and reels views, TikTok views and followers, YouTube subscribers and watch hours, Telegram members, Facebook engagement, and more at wholesale rates.',
  },
  {
    question: 'Is GhouriSMM available for USA, UK, and international customers?',
    answer:
      'Yes. GhouriSMM serves customers across the USA, UK, Europe, and worldwide with multi-currency pricing, automated order tracking, and 24/7 support.',
  },
  {
    question: 'How fast do orders start and do services include refill guarantees?',
    answer:
      'Each service displays its synced average delivery time, minimum and maximum limits, and refill policy directly on the order page before you confirm payment.',
  },
];

export function SeoManager() {
  const location = useLocation();
  const { siteSettings, cmsConfig, services } = useAppState();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const rawBrand = (siteSettings.siteName || 'GhouriSMM').trim();
    const brand = rawBrand.toLowerCase() === 'ghourismm' ? 'GhouriSMM' : rawBrand;
    const origin = window.location.origin;
    const pathname = location.pathname || '/';
    const canonicalUrl = `${origin}${pathname}`;
    const ogImageUrl = `${origin}/og-cover.jpg`;

    const savedTitle = siteSettings.seoTitle?.trim() || '';
    const savedDesc = siteSettings.seoDescription?.trim() || '';
    const defaultHomeTitle =
      savedTitle && !LEGACY_TITLES.has(savedTitle) && !EXCLUDED_SEO_REGEX.test(savedTitle)
        ? savedTitle
        : GLOBAL_SEO_TITLE;
    const defaultHomeDesc =
      savedDesc && !LEGACY_DESCRIPTIONS.has(savedDesc) && !EXCLUDED_SEO_REGEX.test(savedDesc)
        ? savedDesc
        : GLOBAL_SEO_DESCRIPTION;

    let config: RouteSeoConfig;

    if (pathname === '/') {
      config = {
        title: defaultHomeTitle,
        description: defaultHomeDesc,
        robots: 'index, follow',
        ogType: 'website',
      };
    } else if (pathname === '/services') {
      config = {
        title: `${brand} Services — Buy Instagram Followers, TikTok Views & More`,
        description: `Browse live wholesale rates on ${brand}, the global cheap SMM panel for USA, UK & worldwide. Buy Instagram followers, TikTok views & YouTube subscribers.`,
        robots: 'index, follow',
        ogType: 'website',
      };
    } else if (pathname === '/terms') {
      config = {
        title: `Terms of Service — ${brand}`,
        description: `Review the Terms of Service, order fulfillment rules, and platform policies governing reseller and agency accounts on ${brand}.`,
        robots: 'index, follow',
        ogType: 'article',
      };
    } else if (pathname === '/privacy') {
      config = {
        title: `Privacy Policy — ${brand}`,
        description: `Learn how ${brand} collects, encrypts, and protects customer account credentials, order logs, and billing records.`,
        robots: 'index, follow',
        ogType: 'article',
      };
    } else if (pathname === '/refund-policy') {
      config = {
        title: `Refund Policy — ${brand}`,
        description: `Read how ${brand} handles automatic partial refunds, canceled orders, and wallet credit adjustments for SMM campaigns.`,
        robots: 'index, follow',
        ogType: 'article',
      };
    } else if (pathname === '/login') {
      config = {
        title: `Sign In — ${brand}`,
        description: `Sign in to your ${brand} dashboard to launch social media campaigns, track live orders, and manage your wallet balance.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    } else if (pathname === '/signup' || pathname === '/register') {
      config = {
        title: `Create Account — ${brand}`,
        description: `Create a ${brand} account to access wholesale SMM pricing, instant API v2 integration, and automated fulfillment.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    } else if (pathname === '/forgot-password') {
      config = {
        title: `Reset Password — ${brand}`,
        description: `Recover access to your ${brand} account via secure email verification.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    } else if (pathname.startsWith('/dashboard')) {
      config = {
        title: `Client Dashboard — ${brand}`,
        description: `Manage orders, wallet deposits, support tickets, and API keys inside your ${brand} dashboard.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    } else if (pathname.startsWith('/admin')) {
      config = {
        title: `Admin Control Plane — ${brand}`,
        description: `${brand} administration console.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    } else {
      config = {
        title: `Page Not Found — ${brand}`,
        description: `The requested page could not be found on ${brand}. Explore our live SMM services catalog or return home.`,
        robots: 'noindex, nofollow',
        ogType: 'website',
      };
    }

    const effectiveRobots =
      config.robots === 'index, follow'
        ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        : 'noindex, nofollow';

    document.title = config.title;
    upsertCanonical(canonicalUrl);
    upsertHreflang('en', canonicalUrl);
    upsertHreflang('x-default', canonicalUrl);

    upsertMeta('name', 'description', config.description);
    upsertMeta('name', 'keywords', GLOBAL_SEO_KEYWORDS);
    upsertMeta('name', 'robots', effectiveRobots);
    upsertMeta('name', 'googlebot', effectiveRobots);

    upsertMeta('property', 'og:type', config.ogType);
    upsertMeta('property', 'og:locale', 'en_US');
    upsertMeta('property', 'og:site_name', brand);
    upsertMeta('property', 'og:title', config.title);
    upsertMeta('property', 'og:description', config.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', ogImageUrl);
    upsertMeta('property', 'og:image:alt', `${brand} — Global Cheap SMM Panel for USA, UK & Worldwide`);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', config.title);
    upsertMeta('name', 'twitter:description', config.description);
    upsertMeta('name', 'twitter:image', ogImageUrl);
    upsertMeta('name', 'twitter:image:alt', `${brand} — Global Cheap SMM Panel for USA, UK & Worldwide`);

    if (pathname === '/') {
      const cmsFaqClean = (cmsConfig.faqs || []).filter(
        (f) =>
          f.question?.trim() &&
          f.answer?.trim() &&
          !EXCLUDED_SEO_REGEX.test(f.question) &&
          !EXCLUDED_SEO_REGEX.test(f.answer)
      );
      const faqSource = cmsFaqClean.length >= 3 ? cmsFaqClean : GLOBAL_FAQ_ITEMS;
      const faqItems = faqSource.map((f) => ({
        '@type': 'Question',
        name: f.question.trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer.trim(),
        },
      }));

      const graph: Record<string, unknown>[] = [
        {
          '@type': 'Organization',
          name: brand,
          alternateName: `${brand} Global SMM Panel`,
          url: origin,
          logo: `${origin}/apple-touch-icon.jpg`,
          description: `${brand} is a Global SMM Panel offering affordable social media marketing services for USA, UK, and worldwide creators, brands, and resellers.`,
          areaServed: ['US', 'GB', 'Worldwide'],
          email: siteSettings.supportEmail || undefined,
        },
        {
          '@type': 'WebSite',
          name: brand,
          url: origin,
          inLanguage: 'en',
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/services?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'WebApplication',
          name: brand,
          url: canonicalUrl,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'All',
          description: config.description,
          areaServed: ['US', 'GB', 'Worldwide'],
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: siteSettings.currency || 'USD',
          },
        },
      ];

      if (faqItems.length > 0) {
        graph.push({
          '@type': 'FAQPage',
          mainEntity: faqItems,
        });
      }

      upsertStructuredData({
        '@context': 'https://schema.org',
        '@graph': graph,
      });
    } else if (pathname === '/services') {
      const enabledServices = services.filter((s) => s.enabled && !s.providerUnavailable).slice(0, 20);
      upsertStructuredData({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: brand, item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Services', item: canonicalUrl },
            ],
          },
          {
            '@type': 'CollectionPage',
            name: config.title,
            url: canonicalUrl,
            description: config.description,
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: enabledServices.length,
              itemListElement: enabledServices.map((svc, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                item: {
                  '@type': 'Service',
                  name: svc.name,
                  category: svc.category,
                  offers: {
                    '@type': 'Offer',
                    price: String(svc.ratePer1000),
                    priceCurrency: siteSettings.currency || 'USD',
                  },
                },
              })),
            },
          },
        ],
      });
    } else {
      const pageLabel =
        pathname === '/terms'
          ? 'Terms of Service'
          : pathname === '/privacy'
            ? 'Privacy Policy'
            : pathname === '/refund-policy'
              ? 'Refund Policy'
              : config.title;
      upsertStructuredData({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: brand, item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: pageLabel, item: canonicalUrl },
            ],
          },
          {
            '@type': 'WebPage',
            name: config.title,
            url: canonicalUrl,
            description: config.description,
          },
        ],
      });
    }
  }, [
    location.pathname,
    siteSettings.siteName,
    siteSettings.seoTitle,
    siteSettings.seoDescription,
    siteSettings.supportEmail,
    siteSettings.currency,
    cmsConfig.faqs,
    services,
  ]);

  return null;
}
