import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X, ArrowUpDown } from 'lucide-react';
import { CATEGORIES } from '../data/initialEchoes';
import { formatNumber } from '../utils/formatters';

function SearchFilterBar({
  searchQuery,
  onSearchChange,
  activeCategory,
  onSelectCategory,
  sortBy,
  onSortChange,
  categoryCounts
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="search-filter-wrapper">
      <div className="search-box-container">
        <Search className="search-box-icon" size={20} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('feed.searchPlaceholder')}
          className="search-input-field"
        />
        {searchQuery && (
          <button 
            className="search-clear-btn" 
            onClick={() => onSearchChange('')}
            aria-label={t('common.clearSearch')}
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="filter-controls-row">
        {/* Category Pills */}
        <div className="category-chips-list">
          {CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.id] ?? 0;
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                className={`category-chip ${isSelected ? 'selected' : ''}`}
              >
                <span>{t(`categories.${cat.id}`, { defaultValue: cat.label })}</span>
                <span className="chip-count">{formatNumber(count, i18n.language)}</span>
              </button>
            );
          })}
        </div>

        {/* Sort Selector */}
        <div className="sort-selector-box">
          <ArrowUpDown size={15} className="sort-icon" />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="sort-dropdown"
          >
            <option value="newest">{t('feed.sortNewest')}</option>
            <option value="most-felt">{t('feed.sortMostFelt')}</option>
            <option value="most-shared">{t('feed.sortMostShared')}</option>
            <option value="most-discussed">{t('feed.sortMostDiscussed')}</option>
          </select>
        </div>
      </div>
    </div>
  );
}

export default React.memo(SearchFilterBar);
