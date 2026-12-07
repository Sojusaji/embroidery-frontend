import React from 'react';
import { motion } from 'framer-motion';
import { LoadingSpinner } from '../../../utils/LoadingSpinner';

const TREND_STYLES = {
  up: {
    badge: "bg-emerald-500/20 text-emerald-400",
    arrow: "↑",
  },
  down: {
    badge: "bg-rose-500/20 text-rose-400",
    arrow: "↓",
  },
  neutral: {
    badge: "bg-white/10 text-gray-400",
    arrow: "—",
  },
};

const StatCard = ({
  title,
  value,
  icon: Icon,
  trend = 'neutral',
  trendValue = '0%',
  delay = 0,
  isLoading = false,
}) => {
  const hasValue = value !== undefined && value !== null && value !== '';
  const currentTrend = TREND_STYLES[trend] ?? TREND_STYLES.neutral;
  console.log('currentTrend:', currentTrend);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="glass-panel p-6 bg-black/30 border border-white/5 rounded-2xl relative overflow-hidden group"
    >
      <div
        aria-hidden="true"
        className="absolute -right-6 -top-6 w-24 h-24 bg-primary/10 rounded-full blur-2xl group-hover:bg-primary/20 transition-all duration-500"
      />

      {isLoading ? (
        <div className="min-h-[112px] flex items-center justify-center relative z-10">
          <LoadingSpinner value={isLoading} />
        </div>
      ) : (
        <>
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div>
              <p className="text-gray-400 text-sm font-medium mb-1">{title}</p>
              <h3 className="text-3xl font-bold text-white tracking-tight">
                {hasValue ? value : '—'}
              </h3>
            </div>

            {Icon && (
              <div className="p-3 bg-white/5 rounded-xl text-primary border border-white/10 group-hover:border-primary/50 transition-colors">
                <Icon className="w-6 h-6" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm relative z-10 mt-4">
            <span
              className={`px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${currentTrend.badge}`}
            >
              {currentTrend.arrow && (
                <span aria-hidden="true">{currentTrend.arrow}</span>
              )}
              {trendValue}
            </span>
            <span className="text-gray-500">vs last month</span>
          </div>
        </>
      )}
    </motion.div>
  );
};

export default StatCard;
