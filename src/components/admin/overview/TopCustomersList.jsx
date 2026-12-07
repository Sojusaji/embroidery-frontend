import React from 'react';
import { LoadingSpinner } from '../../../utils/LoadingSpinner';

const STATUS_STYLES = {
  'Large Orders': 'bg-amber-500/20 text-amber-400',
  'Medium Orders': 'bg-blue-500/20 text-blue-400',
  'Small Orders': 'bg-rose-500/20 text-rose-400',
};

const normalizeCustomer = (customer = {}) => {
  const {
    userId,
    email = '—',
    name = 'Customer',
    totalOrders = 0,
    totalSpent = 0,
    status = 'Standard',
  } = customer;

  return {
    key: userId ?? email,
    email,
    name,
    totalOrders,
    totalSpent,
    status,
    badgeStyle: STATUS_STYLES[status] ?? 'bg-white/10 text-gray-300',
  };
};

const TopCustomersList = ({ setActiveTab, topCustomers = [], isLoading = false }) => {
  const customers = Array.isArray(topCustomers)
    ? topCustomers.map(normalizeCustomer)
    : [];

  return (
    <div className="glass-panel bg-black/30 border border-white/5 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-white/5 flex justify-between items-center gap-4">
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-white">Customer Insights</h3>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            Overview of top customer spending behavior.
          </p>
        </div>
        {setActiveTab && (
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className="text-primary text-sm hover:text-primary-light font-medium cursor-pointer shrink-0"
          >
            View All
          </button>
        )}
      </div>


      {isLoading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner value={isLoading} />
        </div>
      ) : customers.length === 0 ? (
        <div className="py-12 px-6 text-center text-sm text-gray-400">
          No customer activity recorded yet.
        </div>
      ) : (
        <>
          <div className="p-4 space-y-3 md:hidden">
            {customers.map((customer) => (
              <div
                key={customer.key}
                className="rounded-xl border border-white/10 bg-white/5 p-4 transition-all duration-200 hover:border-white/25 hover:bg-white/10 active:scale-[0.99] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-white font-semibold truncate">{customer.name}</p>
                    <p className="text-xs text-gray-400 truncate mt-0.5">{customer.email}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${customer.badgeStyle}`}
                  >
                    {customer.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 text-sm">
                  <div>
                    <p className="text-xs text-gray-400">Total Orders</p>
                    <p className="text-white font-medium mt-0.5">
                      {customer.totalOrders.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-400">Total Spent</p>
                    <p className="text-emerald-400 font-semibold mt-0.5">
                      ₹{customer.totalSpent.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP VIEW: Structured Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/5 text-gray-400 text-sm">
                  <th className="py-4 px-6 font-medium">Customer</th>
                  <th className="py-4 px-6 font-medium">Total Orders</th>
                  <th className="py-4 px-6 font-medium">Total Spent</th>
                  <th className="py-4 px-6 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {customers.map((customer) => (
                  <tr
                    key={customer.key}
                    className="hover:bg-white/5 transition-colors group"
                  >
                    <td className="py-4 px-6">
                      <div className="flex flex-col">
                        <span className="text-white font-medium group-hover:text-primary transition-colors">
                          {customer.name}
                        </span>
                        <span className="text-sm text-gray-500">{customer.email}</span>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-gray-300">
                      {customer.totalOrders.toLocaleString('en-IN')}
                    </td>
                    <td className="py-4 px-6 text-emerald-400 font-medium">
                      ₹{customer.totalSpent.toLocaleString('en-IN')}
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${customer.badgeStyle}`}
                      >
                        {customer.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default TopCustomersList;