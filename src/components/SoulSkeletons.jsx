import React from 'react';

export function SoulListSkeleton({ count = 3 }) {
  return (
    <div className="soul-skeleton-stack" aria-busy="true" aria-label="Loading Sanctuary content">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="soul-skeleton-row">
          <div className="soul-skeleton-avatar shimmer" />
          <div className="soul-skeleton-lines">
            <div className="soul-skeleton-line w60 shimmer" />
            <div className="soul-skeleton-line w90 shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SoulGridSkeleton({ count = 6 }) {
  return (
    <div className="soul-skeleton-grid" aria-busy="true" aria-label="Loading Echoes">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="soul-skeleton-tile shimmer" />
      ))}
    </div>
  );
}

export function ProfileHeroSkeleton() {
  return (
    <div className="soul-profile-skeleton" aria-busy="true" aria-label="Loading anonymous profile">
      <div className="soul-skeleton-circle-lg shimmer" />
      <div className="soul-skeleton-line w45 shimmer" />
      <div className="soul-skeleton-line w30 shimmer" />
      <div className="soul-skeleton-line w70 shimmer" />
    </div>
  );
}
