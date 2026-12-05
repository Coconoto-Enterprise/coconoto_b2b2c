import React from 'react';
import { Link } from 'react-router-dom';
import FigmaNav from '@/components/figma/FigmaNav';
import Footer from '@/components/Footer';
import { LEGAL_UPDATED } from '../../../lib/legal-content.js';
import type { LegalBlock, LegalPage } from '@/types/legal';

/**
 * Renders `**bold**` inside otherwise-plain strings. The content module stores
 * every block as a string so the same text can also be server-rendered by
 * `api/seo.js`, where a React node is not an option.
 */
const inline = (text: string): React.ReactNode =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );

const renderBlock = (block: LegalBlock, key: string): React.ReactNode => {
  if (block.p) return <p key={key} className="text-[15px] leading-7 text-[#4b4038] mb-4">{inline(block.p)}</p>;

  if (block.h3)
    return (
      <h3 key={key} className="text-base font-bold text-[#6F4A32] mt-6 mb-3">
        {block.h3}
      </h3>
    );

  if (block.ul)
    return (
      <ul key={key} className="list-disc pl-6 space-y-2 text-[15px] leading-7 text-[#4b4038] mb-4">
        {block.ul.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>
    );

  if (block.note)
    return (
      <div key={key} className="bg-[#f4f8ef] border-l-4 border-[#17AD10] p-5 rounded-r-lg mb-4">
        <p className="text-[15px] leading-7 text-[#3f362e] m-0">{inline(block.note)}</p>
      </div>
    );

  if (block.dl)
    return (
      <div key={key} className="bg-[#faf7f3] border border-[#e9ded1] p-6 rounded-xl space-y-3 text-[15px] leading-7 text-[#4b4038] mb-4">
        {block.dl.map(([term, value], i) => (
          <p key={i} className="m-0">
            <strong className="text-[#6F4A32]">{term}:</strong> {inline(value)}
          </p>
        ))}
      </div>
    );

  return null;
};

export default function LegalDocument({ page, children }: { page: LegalPage; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <FigmaNav />

      <div className="flex-grow bg-[#faf7f3] py-12">
        <div className="container mx-auto px-6">
          <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-[0_8px_40px_rgba(31,22,17,0.08)] border border-[#ece3d8] p-6 sm:p-10">
            <div className="mb-10 border-b border-[#ece3d8] pb-8 text-center">
              <span className="inline-block h-1 w-12 rounded-full bg-[#17AD10] mb-5" />
              <h1 className="text-3xl sm:text-4xl font-bold mb-3 text-[#6F4A32]">
                {page.heading}
              </h1>
              <p className="text-[#8a7a6b] text-xs uppercase tracking-[0.12em]">
                Last updated: {LEGAL_UPDATED}
              </p>
            </div>

            {page.intro && (
              <p className="text-[15px] leading-8 text-[#4b4038] mb-10 bg-[#faf7f3] border border-[#ece3d8] rounded-xl p-6">
                {inline(page.intro)}
              </p>
            )}

            <div className="space-y-10">
              {page.sections.map((section, si) => (
                <section key={si} className="scroll-mt-24">
                  <div className="flex items-start gap-4 mb-4">
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f0f7ec] text-xs font-bold text-[#17AD10]">
                      {String(si + 1).padStart(2, '0')}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#6F4A32] leading-tight">
                      {section.heading}
                    </h2>
                  </div>
                  <div className="pl-0 sm:pl-12">
                    {section.blocks.map((block, bi) => renderBlock(block, `${si}-${bi}`))}
                  </div>
                </section>
              ))}
            </div>

            {children && <div className="mt-10">{children}</div>}

            <div className="mt-10 pt-8 border-t border-gray-200 text-center">
              <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#17AD10] hover:text-[#15950e]">
                <span aria-hidden="true">←</span> Back to Home
              </Link>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
