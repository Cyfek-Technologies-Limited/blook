'use client';

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, ApiError, FeedPost, postSlug } from './lib/api';
import { showGoogleOneTap } from './lib/google-one-tap';
import { uploadMedia } from './lib/media';
import { allowedPostCategories, type AllowedPostCategory, type PostCategory, type PostVendorScope } from './lib/post-categories';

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
  vendorId?: string;
  vendorSlug?: string;
  serviceId?: string;
  isLiked?: boolean;
  isSaved?: boolean;
};
type Slot = { startAt: string; endAt: string; staffId: string | null };

function fromApiPost(post: FeedPost): Post | null {
  const media = post.media?.[0];
  if (!media?.mediaUrl) return null;
  const amount = post.service?.price;
  const price = typeof amount === 'number'
    ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: post.service?.currency || 'NGN', maximumFractionDigits: 0 }).format(amount / 100)
    : 'Price on request';
  return {
    id: post.id,
    category: post.category?.name ?? 'Beauty',
    title: post.caption?.split('\n')[0]?.trim() || post.service?.name || post.category?.name || 'Beauty look',
    vendor: post.vendor?.businessName || 'Beauty professional',
    service: post.service?.name || post.template?.name || post.category?.name || 'Beauty service',
    location: [post.location?.city, post.location?.state].filter(Boolean).join(', ') || 'Nigeria',
    price,
    image: media.thumbnailUrl || media.mediaUrl,
    ratio: media.width && media.height ? String(media.width / media.height) : '0.8',
    description: post.caption || post.service?.name || 'Discover this look on Blook.',
    likes: post._count?.likes ?? 0,
    comments: post._count?.comments ?? 0,
    vendorId: post.vendor?.id,
    vendorSlug: post.vendor?.slug,
    serviceId: post.service ? (post as FeedPost & { serviceId?: string }).serviceId : undefined,
    isLiked: Boolean(post.likes?.length),
    isSaved: Boolean(post.saves?.length),
  };
}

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
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showGooglePrompt, setShowGooglePrompt] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlots, setBookingSlots] = useState<Slot[]>([]);
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [slotsBusy, setSlotsBusy] = useState(false);
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState<'discover' | 'search' | 'profile' | 'messages'>('discover');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<Post | null>(null);
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newTemplateId, setNewTemplateId] = useState('');
  const [newMediaType, setNewMediaType] = useState<'IMAGE' | 'VIDEO'>('IMAGE');
  const [postCategories, setPostCategories] = useState<AllowedPostCategory[]>([]);
  const [taxonomyLoading, setTaxonomyLoading] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newImage, setNewImage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const requireSignedIn = (message: string) => {
    setNotice(message);
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.assign(`/auth?mode=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
  };

  const ensureSignedIn = async (message: string) => {
    if (hasSession) return true;
    try {
      const response = await fetch('/api/auth/get-session', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('Session check failed');
      const result = await response.json().catch(() => null) as { user?: unknown; session?: unknown } | null;
      if (result?.user || result?.session) {
        setHasSession(true);
        return true;
      }
      requireSignedIn(message);
      return false;
    } catch {
      setNotice('Could not check your sign-in status. Please try again.');
      return false;
    }
  };

  const continueWithGoogle = async () => {
    setGoogleBusy(true);
    try {
      const response = await fetch('/api/auth/sign-in/social', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'google', callbackURL: `${window.location.origin}/auth/continue` }),
      });
      const result = await response.json().catch(() => null) as { url?: string; message?: string; error?: { message?: string } } | null;
      if (!response.ok || !result?.url) throw new Error(result?.message ?? result?.error?.message ?? 'Google sign-in is not available right now.');
      window.location.assign(result.url);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Google sign-in failed.'); setGoogleBusy(false); }
  };

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setFeedLoading(true);
      setFeedError('');
      try {
        const params = new URLSearchParams({ limit: '50' });
        if (category !== 'All' && category !== 'Hair') params.set('category', postSlug(category));
        const result = await apiRequest<FeedPost[]>(`/v1/feed?${params}`);
        if (cancelled) return;
        const mapped = result.data.map(fromApiPost).filter((post): post is Post => Boolean(post));
        setPosts(mapped);
        setLiked(mapped.filter(post => post.isLiked).map(post => post.id));
        setSaved(mapped.filter(post => post.isSaved).map(post => post.id));
        setNextCursor(result.meta?.nextCursor ?? null);
        setHasMore(Boolean(result.meta?.hasMore));
      } catch (error) {
        if (cancelled) return;
        setFeedError(error instanceof Error ? error.message : 'Could not load the Blook feed.');
      } finally {
        if (!cancelled) setFeedLoading(false);
      }
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [category]);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    fetch('/api/auth/get-session', { credentials: 'same-origin' })
      .then(response => response.json())
      .then(result => {
        if (!cancelled) setHasSession(Boolean(result?.user || result?.session));
        if (cancelled || result?.user || result?.session) return;
        timer = window.setTimeout(() => {
          if (sessionStorage.getItem('blook-auth-prompt-dismissed')) return;
          const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
          if (googleClientId) showGoogleOneTap(googleClientId, () => window.location.assign('/auth/continue'), () => setShowGooglePrompt(true), message => { setNotice(message); setShowGooglePrompt(true); });
          else setShowGooglePrompt(true);
        }, 10_000);
      })
      .catch(() => {
        if (cancelled) return;
        setHasSession(false);
        timer = window.setTimeout(() => {
          if (sessionStorage.getItem('blook-auth-prompt-dismissed')) return;
          const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
          if (googleClientId) showGoogleOneTap(googleClientId, () => window.location.assign('/auth/continue'), () => setShowGooglePrompt(true), message => { setNotice(message); setShowGooglePrompt(true); });
          else setShowGooglePrompt(true);
        }, 10_000);
      });
    return () => { cancelled = true; if (timer) window.clearTimeout(timer); };
  }, []);

  const openProfile = () => {
    if (hasSession !== true) window.location.assign('/auth?mode=sign-in&returnTo=%2F');
    else setPage('profile');
  };

  useEffect(() => {
    if (!showBooking || !detail?.vendorId || !detail.serviceId || !bookingDate) {
      setBookingSlots([]);
      return;
    }
    let cancelled = false;
    setSlotsBusy(true);
    setBookingSlots([]);
    setBookingSlot('');
    const params = new URLSearchParams({ vendorId: detail.vendorId, serviceId: detail.serviceId, date: bookingDate });
    apiRequest<{ slots: Slot[] }>(`/v1/availability/slots?${params}`)
      .then(result => { if (!cancelled) setBookingSlots(result.data.slots); })
      .catch(error => { if (!cancelled) setNotice(error instanceof Error ? error.message : 'Could not load appointment times.'); })
      .finally(() => { if (!cancelled) setSlotsBusy(false); });
    return () => { cancelled = true; };
  }, [showBooking, detail?.vendorId, detail?.serviceId, bookingDate]);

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

  const toggleLike = async (id: string) => {
    if (!await ensureSignedIn('Sign in to like this post.')) return;
    const wasLiked = liked.includes(id);
    setLiked(items => wasLiked ? items.filter(item => item !== id) : [...items, id]);
    setPosts(items => items.map(post => post.id === id ? { ...post, likes: Math.max(0, post.likes + (wasLiked ? -1 : 1)) } : post));
    try { await apiRequest(`/v1/posts/${encodeURIComponent(id)}/like`, { method: wasLiked ? 'DELETE' : 'POST' }); }
    catch (error) {
      setLiked(items => wasLiked ? [...items, id] : items.filter(item => item !== id));
      setPosts(items => items.map(post => post.id === id ? { ...post, likes: Math.max(0, post.likes + (wasLiked ? 1 : -1)) } : post));
      if (error instanceof ApiError && error.status === 401) requireSignedIn('Sign in to like this post.');
      else setNotice(error instanceof Error ? error.message : 'Could not like this post.');
    }
  };
  const toggleSave = async (id: string) => {
    if (!await ensureSignedIn('Sign in to save this post.')) return;
    const wasSaved = saved.includes(id);
    setSaved(items => wasSaved ? items.filter(item => item !== id) : [...items, id]);
    try { await apiRequest(`/v1/posts/${encodeURIComponent(id)}/save`, { method: wasSaved ? 'DELETE' : 'POST' }); }
    catch (error) {
      setSaved(items => wasSaved ? [...items, id] : items.filter(item => item !== id));
      if (error instanceof ApiError && error.status === 401) requireSignedIn('Sign in to save this post.');
      else setNotice(error instanceof Error ? error.message : 'Could not save this post.');
    }
  };

  const onImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setNewMediaType(file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE');
    setNewImage(URL.createObjectURL(file));
  };

  const submitBooking = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail?.serviceId || !bookingSlot) return;
    setBookingBusy(true);
    try {
      const slot = bookingSlots.find(item => item.startAt === bookingSlot);
      if (!slot) throw new Error('Choose an available appointment time.');
      const hold = await apiRequest<{ token: string }>('/v1/bookings/holds', { method: 'POST', body: JSON.stringify({ serviceId: detail.serviceId, startAt: slot.startAt, ...(slot.staffId ? { staffId: slot.staffId } : {}) }) });
      const booking = await apiRequest<{ id: string; depositAmount: number; status: string }>('/v1/bookings', { method: 'POST', body: JSON.stringify({ serviceId: detail.serviceId, startAt: slot.startAt, timezone: 'Africa/Lagos', holdToken: hold.data.token }) });
      if (booking.data.depositAmount > 0) {
        const payment = await apiRequest<{ checkoutUrl: string }>('/v1/payments/initialize', { method: 'POST', body: JSON.stringify({ bookingId: booking.data.id, callbackUrl: window.location.href }) });
        window.location.assign(payment.data.checkoutUrl);
        return;
      }
      setShowBooking(false); setDetail(null); setNotice('Your appointment has been booked.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) requireSignedIn('Sign in before requesting an appointment.');
      else setNotice(error instanceof Error ? error.message : 'Could not book this appointment.');
    } finally { setBookingBusy(false); }
  };

  const openCreate = async () => {
    setShowCreate(true);
    setCreateError('');
    setNewCategoryId('');
    setNewTemplateId('');
    setTaxonomyLoading(true);
    try {
      const [vendorResult, categoryResult] = await Promise.all([
        apiRequest<PostVendorScope>('/v1/vendors/me'),
        apiRequest<PostCategory[]>('/v1/categories'),
      ]);
      setPostCategories(allowedPostCategories(vendorResult.data, categoryResult.data));
    } catch (error) {
      setPostCategories([]);
      setCreateError(error instanceof Error ? error.message : 'Could not load your posting categories.');
    } finally {
      setTaxonomyLoading(false);
    }
  };

  const createPost = async (event: FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!newTitle.trim() || !file) { setCreateError('Choose a photo or video and add a name before publishing.'); return; }
    const selectedCategory = postCategories.find(item => item.id === newCategoryId);
    if (!selectedCategory) { setCreateError('Choose a category for this post.'); return; }
    if (!newTemplateId || !selectedCategory.templates.some(item => item.id === newTemplateId)) { setCreateError('Choose a sub-service for this post.'); return; }
    setCreating(true);
    setCreateError('');
    try {
      const mediaUrl = await uploadMedia(file, 'post');
      await apiRequest('/v1/posts', { method: 'POST', body: JSON.stringify({ categoryId: selectedCategory.id, templateId: newTemplateId, caption: newTitle.trim(), status: 'PUBLISHED', media: [{ mediaUrl, mediaType: newMediaType }] }) });
      setShowCreate(false); setPage('discover'); setCategory('All'); setNotice('Your post has been published.');
      setNewTitle(''); setNewImage(''); setNewCategoryId(''); setNewTemplateId(''); if (fileRef.current) fileRef.current.value = '';
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) requireSignedIn('Sign in with a vendor account to publish a post.');
      else setCreateError(error instanceof Error ? error.message : 'Could not publish this post.');
    } finally { setCreating(false); }
  };

  const loadMore = async () => {
    if (!nextCursor || !hasMore) return;
    try {
      const result = await apiRequest<FeedPost[]>(`/v1/feed?limit=50&cursor=${encodeURIComponent(nextCursor)}`);
      const additions = result.data.map(fromApiPost).filter((post): post is Post => Boolean(post));
      setPosts(current => [...current, ...additions]);
      setNextCursor(result.meta?.nextCursor ?? null);
      setHasMore(Boolean(result.meta?.hasMore));
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not load more ideas.'); }
  };
  const featuredColumns = Array.from({ length: 6 }, (_, columnIndex) => [posts[columnIndex], posts[columnIndex + 6]].filter((post): post is Post => Boolean(post)));
  const selectedCreateCategory = postCategories.find(item => item.id === newCategoryId) ?? null;

  return <main className="blook-app">
    <header className="site-header">
      <button className="brand-button" aria-label="Blook home" onClick={() => { setPage('discover'); setCategory('All'); setQuery(''); }}><img className="blook-logo" src="/blook.png" alt="Blook"/></button>
      <div className="desktop-search"><Icon name="search" size={20}/><input value={query} onChange={event => { setQuery(event.target.value); setPage('search'); }} placeholder="Search styles, services, or pros" aria-label="Search styles, services, or professionals"/><button aria-label="Clear search" onClick={() => setQuery('')}>{query ? '×' : ''}</button></div>
      <div className="header-actions">
        <button className={`create-post-button ${hasSession === true ? '' : 'guest-auth-action'}`} aria-label={hasSession === true ? 'Create a post' : 'Sign in or create an account'} onClick={() => { if (hasSession === true) void openCreate(); else window.location.assign('/auth?mode=sign-in&returnTo=%2F'); }}>{hasSession === true && <Icon name="plus" size={25}/>}<span>{hasSession === true ? 'Create' : 'Sign in'}</span></button>
        <button className="icon-action message-action" aria-label="Messages" onClick={() => setPage('messages')}><Icon name="chat" size={24}/></button>
      <button className={`icon-action desktop-profile ${page === 'profile' ? 'active' : ''}`} aria-label="Profile and saved ideas" onClick={openProfile}><Icon name="profile" size={22}/></button>
      </div>
    </header>

    {page !== 'profile' && page !== 'messages' && <nav className="category-strip" aria-label="Beauty categories">{categories.map(item => <button key={item} onClick={() => { setCategory(item); setQuery(''); setPage('discover'); }} className={category === item && page === 'discover' ? 'selected' : ''}>{item}</button>)}</nav>}

    {page === 'discover' && <section className="desktop-discovery" aria-label="Beauty discovery sections">
      {category === 'All' && <><section className="desktop-hero"><div className="desktop-hero-copy"><p className="eyebrow">Your next look starts here</p><h1>Beauty, made discoverable.</h1><p>Discover fresh inspiration, local beauty pros, and services for every version of you.</p></div><div className="desktop-featured-row">{featuredColumns.map((column, columnIndex) => <div className="desktop-featured-column" key={`featured-column-${columnIndex}`}>{column.map((post, rowIndex) => { const ratioIndex = columnIndex + rowIndex * 6; return <article className="desktop-post-card desktop-featured-card" key={`featured-${post.id}`}><div className="desktop-post-image" style={{ aspectRatio: featuredRatios[ratioIndex] || post.ratio }}><button className="desktop-post-open" aria-label={`View ${post.title}`} onClick={() => setDetail(post)}><img src={post.image} alt={post.title}/></button><button className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} aria-label="Like post" onClick={() => toggleLike(post.id)}><Icon name="heart" size={18}/></button><button className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} aria-label="Save post" onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={16}/></button></div><button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button></article>; })}</div>)}</div></section><div className="desktop-section-index"><div><p className="eyebrow">Find your people</p><h2>Explore by service</h2></div><p>Browse a style you love, then meet the professional who can make it yours.</p></div></>}
      {desktopSections.filter(section => category === 'All' || section.title === category || section.categories.includes(category)).map(section => { const sectionPosts = posts.filter(post => section.categories.includes(post.category)); return sectionPosts.length ? <section className="desktop-section" key={section.title}><div className="desktop-section-heading"><div><p className="eyebrow">Discover services</p><h2>{section.title}</h2></div><button onClick={() => setCategory(section.title)}>See all <span>→</span></button></div><div className="desktop-section-row">{sectionPosts.map(post => <article className="desktop-post-card" key={`${section.title}-${post.id}`}><div className="desktop-post-image" style={{ aspectRatio: post.ratio }}><button className="desktop-post-open" aria-label={`View ${post.title}`} onClick={() => setDetail(post)}><img src={post.image} alt={post.title}/></button><button className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} aria-label="Like post" onClick={() => toggleLike(post.id)}><Icon name="heart" size={18}/></button><button className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} aria-label="Save post" onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={16}/></button></div><button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button></article>)}</div></section> : null; })}
    </section>}

    {page === 'search' && <section className="search-panel"><div className="search-field"><Icon name="search" size={21}/><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search braids, nails, stylists..."/><button onClick={() => setQuery('')} aria-label="Clear search">×</button></div><p>Try “knotless braids”, “nails” or a business name.</p></section>}

    {page === 'messages' && <section className="empty-page"><div className="empty-icon"><Icon name="chat" size={30}/></div><h1>Your conversations</h1><p>Messages with beauty professionals will show up here.</p><button onClick={() => { setPage('discover'); setNotice('Choose a post and view the professional profile to start a conversation.'); }}>Explore professionals</button></section>}

    {page === 'profile' && <section className="profile-panel"><div className="profile-avatar">B</div><h1>Your profile</h1><p>Your saved beauty ideas and services</p><div className="profile-stats"><span><b>{saved.length}</b> saved</span><span><b>{liked.length}</b> liked</span></div><button className="profile-edit" onClick={() => void openCreate()}>Share your work</button><h2>Saved ideas</h2></section>}

    {page !== 'messages' && <section className={`feed-wrap ${page === 'discover' ? 'mobile-discovery-only' : ''}`}>
      {page === 'discover' && <div className="feed-heading"><div><p className="eyebrow">Your next look starts here</p><h1>{category === 'All' ? 'Beauty, made discoverable.' : `${category} to love`}</h1></div><span>{visiblePosts.length} ideas</span></div>}
      {page === 'search' && <div className="feed-heading search-results-heading"><div><p className="eyebrow">Blook discovery</p><h1>{query ? `Results for “${query}”` : 'Explore beauty ideas'}</h1></div><span>{visiblePosts.length} results</span></div>}
      {page === 'profile' && <div className="feed-heading saved-heading"><div><p className="eyebrow">Your collection</p><h1>Saved ideas</h1></div><span>{visiblePosts.length} saved</span></div>}
      {feedError && <p className="feed-api-error" role="status">Could not reach the live Blook feed. Showing the saved preview while the connection is unavailable. {feedError}</p>}
      {feedLoading && <p className="feed-api-loading" role="status">Loading the latest looks…</p>}
      {visiblePosts.length ? <div className="masonry-feed">{visiblePosts.map(post => <article className="post-card" key={post.id}>
        <div className="post-image-wrap" style={{ aspectRatio: post.ratio }}>
          <button className="post-open" onClick={() => setDetail(post)} aria-label={`View ${post.title} by ${post.vendor}`}><img src={post.image} alt={`${post.title}, by ${post.vendor}`}/></button>
          <button aria-label={liked.includes(post.id) ? 'Unlike post' : 'Like post'} className={`post-like ${liked.includes(post.id) ? 'is-liked' : ''}`} onClick={() => toggleLike(post.id)}><Icon name="heart" size={20}/></button>
          <button aria-label={saved.includes(post.id) ? 'Remove saved post' : 'Save post'} className={`post-save ${saved.includes(post.id) ? 'is-saved' : ''}`} onClick={() => toggleSave(post.id)}><Icon name="bookmark" size={17}/></button>
        </div>
        <button className="post-copy" onClick={() => setDetail(post)}><span className="post-title">{post.title}</span><span className="post-vendor">{post.vendor}</span><span className="post-price">{post.price}</span></button>
      </article>)}</div> : <div className="empty-state"><h2>{page === 'profile' ? 'No saved ideas yet' : 'No matching ideas yet'}</h2><p>{page === 'profile' ? 'Tap the bookmark on a post to keep it here.' : 'Try another service or search term.'}</p><button onClick={() => { setCategory('All'); setQuery(''); setPage('discover'); }}>Show all ideas</button></div>}
      {page !== 'profile' && hasMore && <button className="load-more" disabled={feedLoading} onClick={loadMore}>Load more ideas</button>}
    </section>}

    <nav className="bottom-nav" aria-label="Main navigation">
      <button className={page === 'discover' ? 'active' : ''} aria-label="Home and discover" onClick={() => { setPage('discover'); setQuery(''); setCategory('All'); }}><Icon name="home"/><span>Discover</span></button>
      <button className={page === 'search' ? 'active' : ''} aria-label="Search" onClick={() => setPage('search')}><Icon name="search"/><span>Search</span></button>
      <button className={page === 'profile' ? 'active' : ''} aria-label="Profile and saved ideas" onClick={openProfile}><Icon name="profile"/><span>Profile</span></button>
    </nav>

    {detail && <div className="dialog-scrim" role="presentation" onClick={() => { setDetail(null); setShowBooking(false); }}><section className="post-dialog" role="dialog" aria-modal="true" aria-label={detail.title} onClick={event => event.stopPropagation()}>
      <button className="dialog-close" aria-label="Close post" onClick={() => { setDetail(null); setShowBooking(false); }}><Icon name="close"/></button>
      <img className="dialog-image" src={detail.image} alt={detail.title}/>
      <div className="dialog-content"><div className="dialog-provider"><span className="vendor-avatar">{detail.vendor.slice(0,1)}</span><div><b>{detail.vendor}</b><span><Icon name="pin" size={14}/>{detail.location}</span></div></div>
        <h2>{detail.title}</h2><p className="dialog-description">{detail.description}</p><div className="dialog-service"><span>{detail.service}</span><b>{detail.price}</b></div><div className="dialog-social"><button onClick={() => toggleLike(detail.id)}><Icon name="heart" size={18}/>{detail.likes + (liked.includes(detail.id) ? 1 : 0)} likes</button><span>{detail.comments} comments</span><button aria-label={saved.includes(detail.id) ? 'Remove saved post' : 'Save post'} onClick={() => toggleSave(detail.id)}><Icon name="bookmark" size={17}/></button></div>
        {showBooking ? <form className="booking-form" onSubmit={submitBooking}>{detail.serviceId && detail.vendorId ? <><label>Choose a date<input required type="date" min={new Date().toLocaleDateString('en-CA')} value={bookingDate} onChange={event => setBookingDate(event.target.value)}/></label><label>Available time<select required value={bookingSlot} onChange={event => setBookingSlot(event.target.value)} disabled={!bookingDate || slotsBusy || !bookingSlots.length}><option value="">{slotsBusy ? 'Loading times…' : bookingSlots.length ? 'Select a time' : bookingDate ? 'No times available' : 'Choose a date first'}</option>{bookingSlots.map(slot => <option key={slot.startAt} value={slot.startAt}>{new Date(slot.startAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' })}</option>)}</select></label><button className="book-button" disabled={bookingBusy || !bookingSlot}>{bookingBusy ? 'Booking…' : 'Continue to booking'}</button></> : <><p>This post does not have a bookable service attached yet.</p><button type="button" className="outline-button" onClick={() => setShowBooking(false)}>Back</button></>}</form> : <div className="dialog-actions"><button className="outline-button" onClick={() => { const vendorPath = detail.vendorSlug || detail.vendorId; if (vendorPath) window.location.assign(`/vendors/${encodeURIComponent(vendorPath)}`); else setNotice('This professional profile is not available yet.'); }}>View Profile</button><button className="book-button" onClick={() => { if (!detail.serviceId || !detail.vendorId) { setShowBooking(true); return; } setBookingDate(''); setShowBooking(true); }}>Book Appointment</button></div>}
      </div>
    </section></div>}

    {showCreate && <div className="dialog-scrim" role="presentation" onClick={() => setShowCreate(false)}><form className="create-dialog" role="dialog" aria-modal="true" aria-label="Create a post" onSubmit={createPost} onClick={event => event.stopPropagation()}><button type="button" className="dialog-close" aria-label="Close create post" onClick={() => setShowCreate(false)}><Icon name="close"/></button><p className="eyebrow">Share your work</p><h2>Create a post</h2><label className="upload-preview">{newImage ? (newMediaType === 'VIDEO' ? <video src={newImage} muted playsInline/> : <img src={newImage} alt="Selected upload preview"/>) : <><Icon name="plus" size={30}/><span>Add a photo or video of your work</span></>}<input ref={fileRef} type="file" accept="image/*,video/*" onChange={onImage}/></label><label>Style or service name<input required value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="e.g. Soft boho braids"/></label><label>Category<select value={newCategoryId} onChange={event => { setNewCategoryId(event.target.value); setNewTemplateId(''); }} disabled={taxonomyLoading || postCategories.length === 0}><option value="">{taxonomyLoading ? 'Loading categories…' : postCategories.length ? 'Select category' : 'No categories available'}</option>{postCategories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Sub-service<select value={newTemplateId} onChange={event => setNewTemplateId(event.target.value)} disabled={!selectedCreateCategory?.templates.length}><option value="">{selectedCreateCategory ? 'Select sub-service' : 'Choose a category first'}</option>{selectedCreateCategory?.templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{createError && <p className="alert alert-error" role="alert">{createError}</p>}<button className="book-button create-submit" disabled={creating || taxonomyLoading || !newCategoryId || !newTemplateId}>{creating ? 'Publishing…' : 'Publish post'}</button></form></div>}

    {showGooglePrompt && <div className="dialog-scrim auth-prompt-scrim" role="presentation" onClick={() => { setShowGooglePrompt(false); sessionStorage.setItem('blook-auth-prompt-dismissed', '1'); }}><section className="google-prompt" role="dialog" aria-modal="true" aria-label="Continue to Blook" onClick={event => event.stopPropagation()}><button className="dialog-close" aria-label="Close sign-in prompt" onClick={() => { setShowGooglePrompt(false); sessionStorage.setItem('blook-auth-prompt-dismissed', '1'); }}><Icon name="close"/></button><img className="prompt-logo" src="/blook.png" alt="Blook"/><p className="eyebrow">Your next look starts here</p><h2>Save your favourites and book beauty services</h2><p>Continue with your Google account to get started.</p><button className="google-sign-in" onClick={continueWithGoogle} disabled={googleBusy}><span className="google-mark">G</span>{googleBusy ? 'Connecting…' : 'Continue with Google'}</button><a href="/auth?mode=sign-in" className="prompt-email-link">Sign in or create an account with email</a></section></div>}

    {notice && <div className="app-toast" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice('')}>×</button></div>}
  </main>;
}
