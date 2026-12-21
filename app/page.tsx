'use client';

import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';

type Post = {
  id: string;
  category: string;
  title: string;
  vendor: string;
  service: string;
  location: string;
  price: string;
  image: string;
  ratio: string;
  description: string;
  likes: number;
  comments: number;
};

const categories = ['All', 'Braids', 'Locs', 'Lashes', 'Nails', 'Haircuts', 'Hair', 'Wigs', 'Natural Hair', 'Makeup', 'Treatments'];
const desktopSections = [
  { title: 'Braids', categories: ['Braids'] },
  { title: 'Locs', categories: ['Locs'] },
  { title: 'Lashes', categories: ['Lashes'] },
  { title: 'Nails', categories: ['Nails'] },
  { title: 'Haircuts', categories: ['Haircuts'] },
  { title: 'Hair', categories: ['Hair', 'Wigs', 'Natural Hair'] },
  { title: 'Makeup', categories: ['Makeup'] },
  { title: 'Treatments', categories: ['Treatments'] },
];
const featuredRatios = ['0.84', '1.0', '1.1', '0.91', '1.12', '0.85', '0.94', '0.78', '0.95', '1.04', '0.9', '0.8'];

const startingPosts: Post[] = [
  { id: 'braids-1', category: 'Braids', title: 'Boho Knotless Braids', vendor: 'Amara Braids Studio', service: 'Medium boho knotless braids', location: 'Lekki, Lagos', price: '₦85,000', image: '/reference/braids-clean.jpg', ratio: '0.69', description: 'Lightweight knotless braids with soft boho curls, finished to frame your face.', likes: 284, comments: 18 },
  { id: 'nails-1', category: 'Nails', title: 'Glossy Almond French Tips', vendor: 'Nail Art by Dara', service: 'Gel extensions and nail art', location: 'Yaba, Lagos', price: '₦28,000', image: '/reference/nails.png', ratio: '0.7', description: 'A clean almond shape with a glossy, delicate French finish.', likes: 192, comments: 12 },
  { id: 'natural-1', category: 'Natural Hair', title: 'Natural Locs Updo', vendor: 'Curl Culture Lagos', service: 'Natural loc care and styling', location: 'Surulere, Lagos', price: '₦32,000', image: '/reference/locs-model.jpg', ratio: '0.74', description: 'A gentle loc refresh finished in a soft, expressive updo.', likes: 346, comments: 24 },
  { id: 'makeup-1', category: 'Makeup', title: 'Soft Glam for Every Day', vendor: 'Zara Beauty Room', service: 'Soft glam makeup', location: 'Victoria Island, Lagos', price: '₦45,000', image: '/reference/makeup-red.jpg', ratio: '0.9', description: 'A warm, polished soft glam look with a skin-first finish.', likes: 428, comments: 31 },
  { id: 'braids-2', category: 'Braids', title: 'Braided Lookbook', vendor: 'Tori Styles', service: 'Knotless braids', location: 'Ikeja, Lagos', price: '₦70,000', image: '/reference/braids-clean.jpg', ratio: '0.78', description: 'A neat protective style with a natural, lightweight feel.', likes: 153, comments: 9 },
  { id: 'lashes-1', category: 'Lashes', title: 'Soft Wispy Lash Set', vendor: 'Lash Loft by Mimi', service: 'Hybrid wispy lash extensions', location: 'Lekki Phase 1, Lagos', price: '₦26,000', image: '/reference/makeup-red.jpg', ratio: '0.84', description: 'Soft volume and airy texture, mapped to complement your eyes.', likes: 216, comments: 15 },
  { id: 'treatment-1', category: 'Treatments', title: 'Restorative Scalp Care', vendor: 'The Hair Clinic', service: 'Scalp detox and steam treatment', location: 'Ikoyi, Lagos', price: '₦38,000', image: '/reference/locs-model.jpg', ratio: '0.77', description: 'A relaxing scalp reset with a deep cleanse and nourishing steam treatment.', likes: 118, comments: 7 },
  { id: 'nails-2', category: 'Nails', title: 'Blush Chrome Nails', vendor: 'Nail Art by Dara', service: 'Builder gel and chrome finish', location: 'Yaba, Lagos', price: '₦24,000', image: '/reference/nails-mint.jpg', ratio: '0.72', description: 'Soft blush tones with a subtle reflective finish.', likes: 309, comments: 22 },
  { id: 'haircut-1', category: 'Haircuts', title: 'Clean Low Taper', vendor: 'Fresh Line Barbers', service: 'Low taper and beard line-up', location: 'Ogudu, Lagos', price: '₦18,000', image: '/reference/locs-model.jpg', ratio: '0.72', description: 'A crisp low taper finished with a clean natural hairline.', likes: 87, comments: 5 },
  { id: 'wigs-1', category: 'Wigs', title: 'Silky Straight Install', vendor: 'Moyo Wig Studio', service: 'Frontal install and styling', location: 'Lekki, Lagos', price: '₦65,000', image: '/reference/braids-clean.jpg', ratio: '0.84', description: 'A smooth, natural-looking install with a soft side part.', likes: 266, comments: 19 },
  { id: 'locs-1', category: 'Locs', title: 'Fresh Retwist and Style', vendor: 'Loc’d by Nneka', service: 'Loc retwist and two-strand style', location: 'Maryland, Lagos', price: '₦35,000', image: '/reference/locs-model.jpg', ratio: '0.63', description: 'A tidy retwist and simple protective finish for healthy locs.', likes: 174, comments: 11 },
  { id: 'makeup-2', category: 'Makeup', title: 'Bridal Glow Preview', vendor: 'Zara Beauty Room', service: 'Bridal makeup trial', location: 'Victoria Island, Lagos', price: '₦55,000', image: '/reference/makeup-red.jpg', ratio: '0.7', description: 'A radiant bridal preview tailored to your skin tone and occasion.', likes: 392, comments: 28 },
  { id: 'makeup-3', category: 'Makeup', title: 'Blue Velvet Lip Look', vendor: 'Ife Beauty Studio', service: 'Editorial makeup', location: 'Lekki, Lagos', price: '₦40,000', image: '/reference/blue-lip.jpg', ratio: '0.78', description: 'A bold, precise lip look for a statement beauty finish.', likes: 241, comments: 17 },
];

const Icon = ({ name, size = 22 }: { name: 'plus' | 'chat' | 'home' | 'search' | 'profile' | 'heart' | 'bookmark' | 'close' | 'pin' | 'send'; size?: number }) => {
  const base = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  const paths = {
    plus: <path d="M12 5v14M5 12h14"/>,
    chat: <><path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 12h.01M12 12h.01M16 12h.01" strokeWidth="2.5"/></>,
    home: <><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/></>,
    search: <><circle cx="10.8" cy="10.8" r="7.3"/><path d="m16.2 16.2 4.3 4.3"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    heart: <path d="M20.8 8.9c0 5.1-8.8 10-8.8 10s-8.8-4.9-8.8-10A4.7 4.7 0 0 1 12 6.1a4.7 4.7 0 0 1 8.8 2.8Z"/>,
    bookmark: <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    send: <><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></>,
  };
  return <svg {...base}>{paths[name]}</svg>;
};

export default function Home() {
  const [posts, setPosts] = useState(startingPosts);
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState<'discover' | 'search' | 'profile' | 'messages'>('discover');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<Post | null>(null);
  const [vendorProfile, setVendorProfile] = useState<Post | null>(null);
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [extraPage, setExtraPage] = useState(0);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Braids');
  const [newPrice, setNewPrice] = useState('');
  const [newImage, setNewImage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const visiblePosts = useMemo(() => {
    let result = posts;
    if (category === 'Hair') result = result.filter(post => ['Braids', 'Locs', 'Natural Hair', 'Wigs', 'Haircuts'].includes(post.category));
    else if (category !== 'All') result = result.filter(post => post.category === category);
    if (query.trim()) {
      const term = query.toLowerCase();
      result = result.filter(post => `${post.title} ${post.vendor} ${post.service} ${post.category} ${post.location}`.toLowerCase().includes(term));
    }
    if (page === 'profile') result = result.filter(post => saved.includes(post.id));
    return result;
  }, [posts, category, query, page, saved]);

  const toggleLike = (id: string) => setLiked(items => items.includes(id) ? items.filter(item => item !== id) : [...items, id]);
  const toggleSave = (id: string) => setSaved(items => items.includes(id) ? items.filter(item => item !== id) : [...items, id]);

  const onImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setNewImage(URL.createObjectURL(file));
  };

  const createPost = (event: FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim()) return;
    const created: Post = {
      id: `local-${Date.now()}`, category: newCategory, title: newTitle.trim(), vendor: 'Your beauty business',
      service: newTitle.trim(), location: 'Lagos', price: newPrice.trim() || 'Price on request',
      image: newImage || '/reference/braids-clean.jpg', ratio: '0.78', description: `${newTitle.trim()} by Your beauty business.`, likes: 0, comments: 0,
    };
    setPosts(current => [created, ...current]);
    setShowCreate(false); setPage('discover'); setCategory('All'); setNotice('Your post has been added to the feed.');
    setNewTitle(''); setNewPrice(''); setNewImage('');
  };

  const loadMore = () => {
    const additions = startingPosts.slice((extraPage % 2) * 6, (extraPage % 2) * 6 + 6).map((post, index) => ({ ...post, id: `${post.id}-more-${extraPage}`, likes: post.likes + (index + 1) * (extraPage + 1) }));
    setPosts(current => [...current, ...additions]);
    setExtraPage(current => current + 1);
  };
  const featuredColumns = Array.from({ length: 6 }, (_, columnIndex) => [posts[columnIndex], posts[columnIndex + 6]].filter((post): post is Post => Boolean(post)));

  return <main className="blook-app">
    <header className="site-header">
      <button className="brand-button" aria-label="Blook home" onClick={() => { setPage('discover'); setCategory('All'); setQuery(''); }}><img className="blook-logo" src="/blook.png" alt="Blook"/></button>
      <div className="desktop-search"><Icon name="search" size={20}/><input value={query} onChange={event => { setQuery(event.target.value); setPage('search'); }} placeholder="Search styles, services, or pros" aria-label="Search styles, services, or professionals"/><button aria-label="Clear search" onClick={() => setQuery('')}>{query ? '×' : ''}</button></div>
      <div className="header-actions">
        <button className="create-post-button" aria-label="Create a post" onClick={() => setShowCreate(true)}><Icon name="plus" size={25}/><span>Create</span></button>
        <button className="icon-action message-action" aria-label="Messages" onClick={() => setPage('messages')}><Icon name="chat" size={24}/></button>
        <button className={`icon-action desktop-profile ${page === 'profile' ? 'active' : ''}`} aria-label="Profile and saved ideas" onClick={() => setPage('profile')}><Icon name="profile" size={22}/></button>
      </div>
    </header>

    {page !== 'profile' && page !== 'messages' && <nav className="category-strip" aria-label="Beauty categories">{categories.map(item => <button key={item} onClick={() => { setCategory(item); setQuery(''); setPage('discover'); }} className={category === item && page === 'discover' ? 'selected' : ''}>{item}</button>)}</nav>}

    {page === 'discover' && <section className="desktop-discovery" aria-label="Beauty discovery sections">
      {category === 'All' && <><section className="desktop-hero"><div className="desktop-hero-copy"><p className="eyebrow">Your next look starts here</p><h1>Beauty, made discoverable.</h1><p>Discover fresh inspiration, local beauty pros, and services for every version of you.</p></div><div className="desktop-featured-row">{featuredColumns.map((column, columnIndex) => <div className="desktop-featured-column" key={`featured-column-${columnIndex}`}>{column.map((post, rowIndex) => { const ratioIndex = columnIndex + rowIndex * 6; return <article className="desktop-post-card desktop-featured-card" key={`featured-${post.id}`}><div className="desktop-post-image" style={{ aspectRatio: featuredRatios[ratioIndex] || post.ratio }}><button className="desktop-post-open" aria-label={`View ${post.title}`} onClick={() => setDetail(post)}><img src={post.image} alt={post.title}/></button><button className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} aria-label="Like post" onClick={() => toggleLike(post.id)}><Icon name="heart" size={18}/></button><button className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} aria-label="Save post" onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={16}/></button></div><button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button></article>; })}</div>)}</div></section><div className="desktop-section-index"><div><p className="eyebrow">Find your people</p><h2>Explore by service</h2></div><p>Browse a style you love, then meet the professional who can make it yours.</p></div></>}
      {desktopSections.filter(section => category === 'All' || section.title === category || section.categories.includes(category)).map(section => { const sectionPosts = posts.filter(post => section.categories.includes(post.category)); return sectionPosts.length ? <section className="desktop-section" key={section.title}><div className="desktop-section-heading"><div><p className="eyebrow">Discover services</p><h2>{section.title}</h2></div><button onClick={() => setCategory(section.title)}>See all <span>→</span></button></div><div className="desktop-section-row">{sectionPosts.map(post => <article className="desktop-post-card" key={`${section.title}-${post.id}`}><div className="desktop-post-image" style={{ aspectRatio: post.ratio }}><button className="desktop-post-open" aria-label={`View ${post.title}`} onClick={() => setDetail(post)}><img src={post.image} alt={post.title}/></button><button className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} aria-label="Like post" onClick={() => toggleLike(post.id)}><Icon name="heart" size={18}/></button><button className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} aria-label="Save post" onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={16}/></button></div><button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button></article>)}</div></section> : null; })}
    </section>}

    {page === 'search' && <section className="search-panel"><div className="search-field"><Icon name="search" size={21}/><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search braids, nails, stylists..."/><button onClick={() => setQuery('')} aria-label="Clear search">×</button></div><p>Try “knotless braids”, “nails” or a business name.</p></section>}

    {page === 'messages' && <section className="empty-page"><div className="empty-icon"><Icon name="chat" size={30}/></div><h1>Your conversations</h1><p>Messages with beauty professionals will show up here.</p><button onClick={() => { setPage('discover'); setNotice('Choose a post and view the professional profile to start a conversation.'); }}>Explore professionals</button></section>}

    {page === 'profile' && <section className="profile-panel"><div className="profile-avatar">B</div><h1>Your profile</h1><p>Your saved beauty ideas and services</p><div className="profile-stats"><span><b>{saved.length}</b> saved</span><span><b>{liked.length}</b> liked</span></div><button className="profile-edit" onClick={() => setShowCreate(true)}>Share your work</button><h2>Saved ideas</h2></section>}

    {page !== 'messages' && <section className={`feed-wrap ${page === 'discover' ? 'mobile-discovery-only' : ''}`}>
      {page === 'discover' && <div className="feed-heading"><div><p className="eyebrow">Your next look starts here</p><h1>{category === 'All' ? 'Beauty, made discoverable.' : `${category} to love`}</h1></div><span>{visiblePosts.length} ideas</span></div>}
      {page === 'search' && <div className="feed-heading search-results-heading"><div><p className="eyebrow">Blook discovery</p><h1>{query ? `Results for “${query}”` : 'Explore beauty ideas'}</h1></div><span>{visiblePosts.length} results</span></div>}
      {page === 'profile' && <div className="feed-heading saved-heading"><div><p className="eyebrow">Your collection</p><h1>Saved ideas</h1></div><span>{visiblePosts.length} saved</span></div>}
      {visiblePosts.length ? <div className="masonry-feed">{visiblePosts.map(post => <article className="post-card" key={post.id}>
        <div className="post-image-wrap" style={{ aspectRatio: post.ratio }}>
          <button className="post-open" onClick={() => setDetail(post)} aria-label={`View ${post.title} by ${post.vendor}`}><img src={post.image} alt={`${post.title}, by ${post.vendor}`}/></button>
          <button aria-label={liked.includes(post.id) ? 'Unlike post' : 'Like post'} className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} onClick={() => toggleLike(post.id)}><Icon name="heart" size={20}/></button>
          <button aria-label={saved.includes(post.id) ? 'Remove saved post' : 'Save post'} className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={17}/><span>{saved.includes(post.id) ? 'Saved' : 'Save'}</span></button>
        </div>
        <button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button>
      </article>)}</div> : <div className="empty-state"><h2>{page === 'profile' ? 'No saved ideas yet' : 'No matching ideas yet'}</h2><p>{page === 'profile' ? 'Tap the bookmark on a post to keep it here.' : 'Try another service or search term.'}</p><button onClick={() => { setCategory('All'); setQuery(''); setPage('discover'); }}>Show all ideas</button></div>}
      {page !== 'profile' && visiblePosts.length > 0 && <button className="load-more" onClick={loadMore}>Load more ideas</button>}
    </section>}

    <nav className="bottom-nav" aria-label="Main navigation">
      <button className={page === 'discover' ? 'active' : ''} aria-label="Home and discover" onClick={() => { setPage('discover'); setQuery(''); setCategory('All'); }}><Icon name="home"/><span>Discover</span></button>
      <button className={page === 'search' ? 'active' : ''} aria-label="Search" onClick={() => setPage('search')}><Icon name="search"/><span>Search</span></button>
      <button className={page === 'profile' ? 'active' : ''} aria-label="Profile and saved ideas" onClick={() => setPage('profile')}><Icon name="profile"/><span>Profile</span></button>
    </nav>

    {detail && <div className="dialog-scrim" role="presentation" onClick={() => { setDetail(null); setShowBooking(false); }}><section className="post-dialog" role="dialog" aria-modal="true" aria-label={detail.title} onClick={event => event.stopPropagation()}>
      <button className="dialog-close" aria-label="Close post" onClick={() => { setDetail(null); setShowBooking(false); }}><Icon name="close"/></button>
      <img className="dialog-image" src={detail.image} alt={detail.title}/>
      <div className="dialog-content"><div className="dialog-provider"><span className="vendor-avatar">{detail.vendor.slice(0,1)}</span><div><b>{detail.vendor}</b><span><Icon name="pin" size={14}/>{detail.location}</span></div></div>
        <h2>{detail.title}</h2><p className="dialog-description">{detail.description}</p><div className="dialog-service"><span>{detail.service}</span><b>{detail.price}</b></div><div className="dialog-social"><button onClick={() => toggleLike(detail.id)}><Icon name="heart" size={18}/>{detail.likes + (liked.includes(detail.id) ? 1 : 0)} likes</button><span>{detail.comments} comments</span><button onClick={() => toggleSave(detail.id)}><Icon name="bookmark" size={17}/>{saved.includes(detail.id) ? 'Saved' : 'Save'}</button></div>
        {showBooking ? <form className="booking-form" onSubmit={event => { event.preventDefault(); setShowBooking(false); setDetail(null); setNotice('Appointment request saved. The professional can confirm your time.'); }}><label>Choose a date<input required type="date"/></label><label>Preferred time<select defaultValue=""><option value="" disabled>Select a time</option><option>10:00 AM</option><option>12:00 PM</option><option>2:00 PM</option><option>4:00 PM</option></select></label><button className="book-button">Request appointment</button></form> : <div className="dialog-actions"><button className="outline-button" onClick={() => { setVendorProfile(detail); setDetail(null); }}>View Profile</button><button className="book-button" onClick={() => setShowBooking(true)}>Book Appointment</button></div>}
      </div>
    </section></div>}

    {vendorProfile && <div className="dialog-scrim" role="presentation" onClick={() => setVendorProfile(null)}><section className="vendor-dialog" role="dialog" aria-modal="true" aria-label={`${vendorProfile.vendor} profile`} onClick={event => event.stopPropagation()}><button className="dialog-close" aria-label="Close profile" onClick={() => setVendorProfile(null)}><Icon name="close"/></button><div className="vendor-profile-head"><span className="vendor-avatar large">{vendorProfile.vendor.slice(0,1)}</span><p className="eyebrow">Beauty professional</p><h2>{vendorProfile.vendor}</h2><span className="vendor-location"><Icon name="pin" size={15}/>{vendorProfile.location}</span><p>Trusted local artist sharing thoughtful, detail-led beauty work.</p></div><div className="vendor-profile-service"><div><b>{vendorProfile.service}</b><span>{vendorProfile.title}</span></div><strong>{vendorProfile.price}</strong></div><div className="vendor-profile-actions"><button className="outline-button" onClick={() => { setVendorProfile(null); setPage('messages'); }}>Message</button><button className="book-button" onClick={() => { setDetail(vendorProfile); setVendorProfile(null); setShowBooking(true); }}>Book Appointment</button></div></section></div>}

    {showCreate && <div className="dialog-scrim" role="presentation" onClick={() => setShowCreate(false)}><form className="create-dialog" role="dialog" aria-modal="true" aria-label="Create a post" onSubmit={createPost} onClick={event => event.stopPropagation()}><button type="button" className="dialog-close" aria-label="Close create post" onClick={() => setShowCreate(false)}><Icon name="close"/></button><p className="eyebrow">Share your work</p><h2>Create a post</h2><label className="upload-preview">{newImage ? <img src={newImage} alt="Selected upload preview"/> : <><Icon name="plus" size={30}/><span>Add a photo of your work</span></>}<input ref={fileRef} type="file" accept="image/*" onChange={onImage}/></label><label>Style or service name<input required value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="e.g. Soft boho braids"/></label><div className="form-row"><label>Category<select value={newCategory} onChange={event => setNewCategory(event.target.value)}>{categories.slice(1).map(item => <option key={item}>{item}</option>)}</select></label><label>Price<input value={newPrice} onChange={event => setNewPrice(event.target.value)} placeholder="e.g. ₦45,000"/></label></div><button className="book-button create-submit">Publish post</button></form></div>}

    {notice && <div className="app-toast" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice('')}>×</button></div>}
  </main>;
}
