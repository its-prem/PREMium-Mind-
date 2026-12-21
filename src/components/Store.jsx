import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import ProductCard from './ProductCard';
import { CATEGORIES, PRODUCTS, getCategory } from '../data/storeData';
import './Store.css';
import { loadCatalog, useCatalog } from '../lib/catalog';
import { isNativeApp } from '../lib/session';

/**
 * The store: first 4 big category cards (Notes, E-Books, Resume Templates,
 * Important Questions). Opening one shows the products inside it.
 */
export default function Store({
  activeCategory,
  onSelectCategory,
  owns,
  onPreview,
  onBuy,
  onOpen,
}) {
  const navigate = useNavigate();
  // The list that comes with the website (storeData.js) holds DEMO products with demo prices. They must never be shown (or bought):
  // until the real products have arrived from the server the store shows "Loading…", and if the server cannot be reached, a retry.
  const { status, source } = useCatalog();
  const live = source === 'server';
  const category = activeCategory ? getCategory(activeCategory) : null;
  const pillsRef = useRef(null);

  // Keep the selected pill in view when there are many categories.
  useEffect(() => {
    const on = pillsRef.current?.querySelector('.is-on');
    on?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }, [activeCategory]);
  const products = category
    ? PRODUCTS.filter((p) => live && p.category === category.id)
    : [];

  /* ---------- Level 1: category cards ---------- */
  if (!category) {
    return (
      <div className="st-cats">
        {CATEGORIES.filter((cat) => !cat.appOnly || isNativeApp()).map((cat) => {
          const items = PRODUCTS.filter((p) => live && p.category === cat.id);
          const ownedCount = items.filter((p) => owns(p.id)).length;
          return (
            <button
              key={cat.id}
              type="button"
              className="st-cat"
              style={{ '--tint': cat.tint }}
              onClick={() => {
                if (!cat.to && !live && status === 'error') loadCatalog(true);
                if (cat.to) navigate(cat.to);
                else onSelectCategory(cat.id);
              }}
            >
              <span className="st-cat-icon">
                <ion-icon name={cat.icon}></ion-icon>
              </span>
              <span className="st-cat-title">{cat.title}</span>
              <span className="st-cat-desc">{cat.desc}</span>
              <span className="st-cat-foot">
                <span className="st-cat-count">
                  {cat.badge
                    ? cat.badge
                    : !live
                      ? status === 'error'
                        ? 'Tap to retry'
                        : <span className="st-wait" aria-label="Loading" />
                      : items.length === 0
                      ? 'Coming Soon'
                      : `${items.length} ${items.length === 1 ? 'item' : 'items'}`}
                </span>
                {ownedCount > 0 && (
                  <span className="st-cat-owned">
                    <ion-icon name="checkmark-circle"></ion-icon> {ownedCount} yours
                  </span>
                )}
                <span className="st-cat-go" aria-hidden="true">
                  <ion-icon name="arrow-forward"></ion-icon>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  /* ---------- Level 2: products inside a category ---------- */
  return (
    <div className="st-view">
      <div className="st-bar">
        <button
          type="button"
          className="st-back"
          onClick={() => onSelectCategory(null)}
        >
          <ion-icon name="arrow-back-outline"></ion-icon>
          <span className="st-back-text">All categories</span>
        </button>
        <div className="st-pills" role="tablist" aria-label="Categories" ref={pillsRef}>
          {CATEGORIES.filter((cat) => !cat.to).map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={cat.id === category.id}
              className={`st-pill ${cat.id === category.id ? 'is-on' : ''}`}
              onClick={() => onSelectCategory(cat.id)}
            >
              <ion-icon name={cat.icon}></ion-icon>
              {cat.title}
            </button>
          ))}
        </div>
      </div>

      <div className="st-head" style={{ '--tint': category.tint }}>
        <span className="st-head-icon">
          <ion-icon name={category.icon}></ion-icon>
        </span>
        <div>
          <h3>{category.title}</h3>
          <p>{category.desc}</p>
        </div>
      </div>

      <div className="pm-cards-grid">
        {!live && status !== 'error' ? (
          // grey cards in the shape of the real ones while the store is on its way
          [1, 2, 3].map((i) => (
            <div key={i} className="st-skel" aria-hidden="true">
              <i />
              <b />
              <b />
              <em />
            </div>
          ))
        ) : !live ? (
          <div className="pm-empty-state">
            <div className="pm-empty-icon">
              <ion-icon name="cloud-offline-outline"></ion-icon>
            </div>
            <h3>Could not load the store</h3>
            <p>Check your internet and try again.</p>
            <button type="button" className="pm-buy-btn pm-empty-btn" onClick={() => loadCatalog(true)}>
              <ion-icon name="refresh-outline"></ion-icon>
              <span>Try again</span>
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="pm-empty-state">
            <div className="pm-empty-icon">
              <ion-icon name="sparkles-outline"></ion-icon>
            </div>
            <h3>New {category.title} Coming Soon!</h3>
            <p>
              {category.soonNote ||
                'We are adding high-quality resources to this category. Meanwhile, have a look at the other categories.'}
            </p>
            {category.whatsapp && (
              <a
                className="pm-buy-btn pm-empty-btn"
                href={`https://wa.me/918709911016?text=${encodeURIComponent(category.whatsapp)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ion-icon name="logo-whatsapp"></ion-icon>
                <span>Ask on WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              className="pm-buy-btn pm-empty-btn"
              onClick={() => onSelectCategory(null)}
            >
              <ion-icon name="grid-outline"></ion-icon>
              <span>View All Categories</span>
            </button>
          </div>
        ) : (
          products.map((course, idx) => (
            <ProductCard
              key={`${category.id}-${course.id}`}
              course={course}
              index={idx}
              owned={owns(course.id)}
              onPreview={onPreview}
              onBuy={onBuy}
              onOpen={onOpen}
            />
          ))
        )}
      </div>
    </div>
  );
}
