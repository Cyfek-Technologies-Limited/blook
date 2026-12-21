'use client';

import { useState } from 'react';

type IconName = 'home' | 'boards' | 'create' | 'bell' | 'messages' | 'settings' | 'camera' | 'mic' | 'chevron' | 'search';

function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  const paths: Record<IconName, React.ReactNode> = {
    home: <><path d="M3.5 10.5 12 3l8.5 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19.5z" fill="currentColor"/><path d="M9.5 13.5h5" stroke="white" strokeWidth="1.5"/></>,
    boards: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M10 3v18"/></>,
    create: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 7v10M7 12h10"/></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
    messages: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/><path d="M8 12h.01M12 12h.01M16 12h.01" strokeWidth="2.4"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.5 2.6-1.7-.6a8 8 0 0 1-1.7 1L15.7 21h-3.4l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.5-2.6 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.2 1.5-2.5 1.7.6a8 8 0 0 1 1.7-1L12.3 3h3.4l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.5 2.5-1.4 1.2a7 7 0 0 1-.1 2.1Z" transform="translate(-1.5 0)"/></>,
    camera: <><path d="M14 4h-4L8 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="12" r="3.5"/></>,
    mic: <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/></>,
    chevron: <path d="m6 9 6 6 6-6"/>,
    search: <><circle cx="10.8" cy="10.8" r="7.3"/><path d="m16.3 16.3 4.2 4.2"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

const columns = [
  [{ src: 'nails.png', alt: 'Glossy almond nails with delicate gold details', cls: 'pin-nails' }, { src: 'lower-left.png', alt: 'Saved style inspiration', cls: 'pin-lower' }, { src: 'horse.png', alt: 'Riding a horse into a sunset', cls: 'pin-horse' }, { src: 'flowers-lower.png', alt: 'Flowers against a blue sky', cls: 'pin-flowers-lower' }],
  [{ src: 'quote.png', alt: 'Focus on yourself. People come and go.', cls: 'pin-quote' }, { src: 'living-room.png', alt: 'A warm and welcoming living room', cls: 'pin-room' }, { src: 'perfume.png', alt: 'A collection of perfume bottles and jewelry', cls: 'pin-perfume pin-offset-47' }, { src: 'healthy-study.png', alt: 'Healthy food and a study routine', cls: 'pin-healthy' }],
  [{ src: 'outfit.png', alt: 'Navy and white outfit and accessories collage', cls: 'pin-outfit' }, { src: 'lower-outfit.png', alt: 'Fashion details', cls: 'pin-short' }, { src: 'tulips-strip.png', alt: 'Pink tulip illustration', cls: 'pin-tulips pin-offset-4' }, { src: 'matcha.png', alt: 'Two iced matcha drinks', cls: 'pin-matcha' }, { src: 'eiffel.png', alt: 'A view of the Eiffel Tower', cls: 'pin-eiffel' }],
  [{ src: 'polkadots.png', alt: 'Black polka dots on a pale pink background', cls: 'pin-polka' }, { src: 'beach.png', alt: 'Palm trees beside a tropical beach', cls: 'pin-beach' }, { src: 'hibiscus.png', alt: 'A large pink hibiscus flower', cls: 'pin-hibiscus' }, { src: 'manicure.png', alt: 'A fresh pink manicure', cls: 'pin-manicure' }],
  [{ src: 'cat.png', alt: 'A cat wearing headphones at a computer', cls: 'pin-cat' }, { src: 'car.png', alt: 'A silver sports car', cls: 'pin-car' }, { src: 'jeans.png', alt: 'Embroidered blue flared jeans', cls: 'pin-jeans pin-offset-55' }, { src: 'puppy.png', alt: 'A small dog relaxing on a bed', cls: 'pin-puppy' }],
];

export default function Home() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('Home');
  const [notice, setNotice] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<{ title: string; price: string; image: string } | null>(null);
  const nav = [
    { label: 'Home', icon: 'home' as const }, { label: 'Your boards', icon: 'boards' as const },
    { label: 'Create', icon: 'create' as const }, { label: 'Notifications', icon: 'bell' as const },
    { label: 'Messages', icon: 'messages' as const },
  ];

  return <main className="min-h-screen bg-white text-[#111]">
    <aside className="desktop-view fixed inset-y-0 left-0 z-20 flex w-[72px] flex-col items-center border-r border-[#dcdcdc] bg-white max-sm:w-[58px]" aria-label="Main navigation">
      <button className="mt-[26px] flex h-9 w-9 items-center justify-center rounded-full text-[#e60023]" aria-label="Pinterest"><span className="pinterest-mark">p</span></button>
      <nav className="mt-[25px] flex flex-col items-center gap-[22px]">
        {nav.map(item => <button key={item.label} title={item.label} aria-label={item.label} onClick={() => { setActive(item.label); setNotice(item.label === 'Home' ? '' : `${item.label} selected`); }} className={`flex h-[50px] w-[50px] items-center justify-center rounded-[15px] transition hover:bg-[#f0f0f0] ${active === item.label && item.label !== 'Home' ? 'bg-[#f0f0f0]' : ''}`}><Icon name={item.icon} size={24}/></button>)}
      </nav>
      <button title="Settings" aria-label="Settings" onClick={() => setNotice('Settings selected')} className="mb-[10px] mt-auto flex h-[50px] w-[50px] items-center justify-center rounded-[15px] hover:bg-[#f0f0f0]"><Icon name="settings" size={24}/></button>
    </aside>

    <section className="desktop-view ml-[72px] min-h-screen px-4 pt-4 max-sm:ml-[58px] max-sm:px-3">
      <header className="sticky top-4 z-10 flex h-12 items-center gap-4 bg-white">
        <form className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-[13px] bg-[#e9e9e4] px-4" onSubmit={e => { e.preventDefault(); setNotice(query.trim() ? `Search results for “${query.trim()}”` : 'Enter a search to find ideas'); }}>
          <Icon name="search" size={19}/>
          <input aria-label="Search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search" className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#555]" />
          <button type="button" aria-label="Search with an image" onClick={() => setNotice('Visual search selected')} className="flex h-10 w-9 items-center justify-center rounded-full hover:bg-[#deded9]"><Icon name="camera" size={25}/></button>
          <button type="button" aria-label="Search with your voice" onClick={() => setNotice('Voice search selected')} className="flex h-10 w-9 items-center justify-center rounded-full hover:bg-[#deded9]"><Icon name="mic" size={23}/></button>
        </form>
        <button aria-label="Profile: C" onClick={() => setNotice('Profile menu')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dce4ff] text-[13px] font-medium text-[#1f2937]">C</button>
        <button aria-label="Open profile menu" onClick={() => setNotice('Profile menu')} className="flex h-8 w-5 shrink-0 items-center justify-center text-[#5f5f5f]"><Icon name="chevron" size={17}/></button>
      </header>

      <div className="sticky top-[87px] z-10 mt-[23px] h-[57px] bg-white px-4">
        <button onClick={() => { setActive('Home'); setNotice(''); }} className="relative h-10 text-[16px] font-semibold">All<span className="absolute -bottom-[1px] left-0 h-[2px] w-full rounded bg-[#111]"/></button>
      </div>
      <div className="feed-grid" aria-label="Ideas feed">
        {columns.map((column, index) => <div className={`feed-column feed-column-${index + 1}`} key={index}>{column.map(pin => <article className={`pin ${pin.cls}`} key={pin.src}><img src={`/reference/${pin.src}`} alt={pin.alt}/></article>)}</div>)}
      </div>
      {notice && <div role="status" className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#222] px-5 py-3 text-sm font-medium text-white shadow-lg">{notice}</div>}
    </section>

    <section className="mobile-view" aria-label="Pinterest mobile feed">
      <header className="mobile-brandbar">
        <div className="mobile-wordmark"><span className="mobile-p-mark">p</span><span>Blup</span></div>
        <button aria-label="Create a pin" onClick={() => setNotice('Create a Pin')} className="mobile-header-action plus-icon">+</button>
        <button aria-label="Messages" onClick={() => setNotice('Messages')} className="mobile-header-action mobile-message"><Icon name="messages" size={28}/><i/></button>
      </header>
      <nav className="mobile-topics" aria-label="Topics">
        {['All', "Women’s suit", 'Outfits', 'Hair', 'Hacks'].map((topic, index) => <button key={topic} onClick={() => setNotice(`${topic} selected`)} className={index === 0 ? 'selected' : ''}>{topic}</button>)}
      </nav>
      <div className="mobile-feed">
        <div className="mobile-feed-columns">
          <div className="mobile-feed-column">
            <button type="button" className="mobile-product" onClick={() => setSelectedProduct({ title: 'Full Loop Braids', price: '₦85,000', image: '/reference/m-braids.jpg' })}><img className="mobile-braids" src="/reference/m-braids.jpg" alt="Braided hairstyle lookbook"/><span className="mobile-product-details"><span className="mobile-product-title">Full Loop Braids <b>•••</b></span><span className="mobile-product-price">₦85,000</span></span></button>
            <button type="button" className="mobile-product mobile-story" onClick={() => setSelectedProduct({ title: 'Homeboy Gave Her Options', price: '₦4,500', image: '/reference/m-story.jpg' })}><img src="/reference/m-story.jpg" alt="A funny text post with a street interview"/><span className="mobile-product-details"><span className="mobile-product-title">Homeboy Gave Her Options <b>•••</b></span><span className="mobile-product-price">₦4,500</span></span></button>
            <button type="button" className="mobile-product" onClick={() => setSelectedProduct({ title: 'Lushmas Sale', price: '₦12,500', image: '/reference/m-sale.jpg' })}><img className="mobile-sale" src="/reference/m-sale.jpg" alt="Lushmas sale pin"/><span className="mobile-product-details"><span className="mobile-product-title">Lushmas Sale <b>•••</b></span><span className="mobile-product-price">₦12,500</span></span></button>
          </div>
          <div className="mobile-feed-column">
            <button type="button" className="mobile-product" onClick={() => setSelectedProduct({ title: 'Blue Suit and Cape', price: '₦270,000', image: '/reference/m-blue-suit.jpg' })}><img className="mobile-blue-suit" src="/reference/m-blue-suit.jpg" alt="Blue suit and cape outfit"/><span className="mobile-product-details"><span className="mobile-product-title">Blue Suit and Cape <b>•••</b></span><span className="mobile-product-price">₦270,000</span></span></button>
            <button type="button" className="mobile-product" onClick={() => setSelectedProduct({ title: 'Indo-Western Muse', price: '₦48,000', image: '/reference/m-fashion-board.jpg' })}><img className="mobile-fashion-board" src="/reference/m-fashion-board.jpg" alt="Indo-Western fashion mood board"/><span className="mobile-product-details"><span className="mobile-product-title">Indo-Western Muse <b>•••</b></span><span className="mobile-product-price">₦48,000</span></span></button>
            <button type="button" className="mobile-product mobile-bottom-partial" onClick={() => setSelectedProduct({ title: 'Beauty Inspiration', price: '₦8,500', image: '/reference/m-next-right.jpg' })}><img src="/reference/m-next-right.jpg" alt="Another idea in the feed"/><span className="mobile-product-details"><span className="mobile-product-title">Beauty Inspiration</span><span className="mobile-product-price">₦8,500</span></span></button>
          </div>
        </div>
        <button className="update-feed" onClick={() => setNotice('Your feed is up to date')}><span>⚙</span> Update your feed</button>
      </div>
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button aria-label="Home" className="mobile-bottom-button active" onClick={() => setNotice('Home')}><Icon name="home" size={25}/></button>
        <button aria-label="Search" className="mobile-bottom-button" onClick={() => setNotice('Search')}><Icon name="search" size={29}/></button>
        <button aria-label="Profile" className="mobile-bottom-button profile-dot" onClick={() => setNotice('Profile')}><span>F</span></button>
      </nav>
      {selectedProduct && <div className="mobile-product-modal" role="dialog" aria-modal="true" aria-label={selectedProduct.title} onClick={() => setSelectedProduct(null)}><div className="mobile-product-dialog" onClick={event => event.stopPropagation()}><button className="mobile-modal-close" aria-label="Close" onClick={() => setSelectedProduct(null)}>×</button><img src={selectedProduct.image} alt=""/><h2>{selectedProduct.title}</h2><p>{selectedProduct.price}</p><button className="mobile-save-button" onClick={() => { setSelectedProduct(null); setNotice('Saved to your ideas'); }}>Save idea</button></div></div>}
      {notice && <div role="status" className="mobile-toast">{notice}</div>}
    </section>
  </main>;
}
