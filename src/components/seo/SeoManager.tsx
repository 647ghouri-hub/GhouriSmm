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

export function SeoManager() {
  const location = useLocation();
  const { siteSettings, cmsConfig, services } = useAppState();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const brand = (siteSettings.siteName || 'GhouriSmm').trim();
    const origin = window.location.origin;
    const pathname = location.pathname || '/';
    const canonicalUrl = `${origin}${pathname}`;
    const ogImageUrl = `${origin}/og-cover.jpg`;

    const defaultHomeTitle =
      siteSettings.seoTitle?.trim() || `${brand} — Next-Gen SMM & Reseller Growth Panel`;
    const defaultHomeDesc =
      siteSettings.seoDescription?.trim() ||
      `Scale social growth with ${brand}. Automated wholesale SMM services, transparent rates, real-time tracking, and API v2 fulfillment.`;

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
        title: `${brand} Services & Wholesale SMM Rate Card`,
        description: `Browse live wholesale social media marketing services and instant API rates across Instagram, TikTok, YouTube, Telegram, Facebook, and X.`,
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
    } else if (pathname === '/signup') {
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

    document.title = config.title;
    upsertCanonical(canonicalUrl);

    upsertMeta('name', 'description', config.description);
    upsertMeta('name', 'robots', config.robots);

    upsertMeta('property', 'og:type', config.ogType);
    upsertMeta('property', 'og:site_name', brand);
    upsertMeta('property', 'og:title', config.title);
    upsertMeta('property', 'og:description', config.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', ogImageUrl);
    upsertMeta('property', 'og:image:alt', `${brand} Automated Social Media Marketing & Reseller Panel`);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', config.title);
    upsertMeta('name', 'twitter:description', config.description);
    upsertMeta('name', 'twitter:image', ogImageUrl);

    if (pathname === '/') {
      const faqItems = (cmsConfig.faqs || [])
        .filter((f) => f.question?.trim() && f.answer?.trim())
        .map((f) => ({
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
          url: origin,
          logo: `${origin}/apple-touch-icon.jpg`,
          email: siteSettings.supportEmail || undefined,
        },
        {
          '@type': 'WebSite',
          name: brand,
          url: origin,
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
      const enabledServices = services.filter((s) => s.enabled).slice(0, 20);
      upsertStructuredData({
        '@context': 'https://schema.org',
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
      });
    } else {
      upsertStructuredData({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: config.title,
        url: canonicalUrl,
        description: config.description,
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
