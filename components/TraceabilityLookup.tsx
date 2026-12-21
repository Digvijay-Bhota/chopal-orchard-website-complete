"use client";

/**
 * TraceabilityLookup.tsx
 * ───────────────────────────────────────────────
 * Batch lookup, backed by `/api/traceability`.
 */

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  QrCode,
  XCircle,
  Calendar,
  MapPin,
  User,
  Share2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

// ─── Types ─────────────────────────────────────
interface TraceabilityResult {
  batchCode: string;
  productName: string;
  productVariety: string;
  harvestDate: string;
  treeBlock: string;
  farmerNotes?: string | null;
  images: string[];
  isVerified: boolean;
}

export default function TraceabilityLookup() {
  const [batchCode, setBatchCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TraceabilityResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const handleSearch = useCallback(async () => {
    const cleanCode = batchCode.trim().toUpperCase();
    if (!cleanCode) {
      setError("Please enter a batch code");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`/api/traceability?batchCode=${encodeURIComponent(cleanCode)}`);
      const data = await response.json();

      if (response.ok) {
        setResult(data);
      } else {
        setError(data.error || "No batch found with that code.");
      }
    } catch (err) {
      console.error("Verification connection error:", err);
      setError("Could not check that code. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [batchCode]);

  const handleShare = useCallback(() => {
    if (navigator.share && result) {
      navigator.share({
        title: `Chopal Orchard — ${result.batchCode}`,
        text: `${result.productName} batch ${result.batchCode}`,
        url: window.location.href,
      });
    }
  }, [result]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch();
  };

  return (
    <section id="traceability" className="py-24 px-6 md:px-12 bg-white">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="text-center mb-16"
        >
          <span className="text-emerald-700 text-sm font-semibold uppercase tracking-widest mb-3 block">
            Farm To Table
          </span>
          <h2 className="font-serif text-4xl md:text-5xl font-bold text-slate-900 mb-4">
            Trace Your Apples
          </h2>
          <p className="text-slate-600 text-lg max-w-2xl mx-auto leading-relaxed">
            Enter the batch code from your box to see its harvest record.
          </p>
        </motion.div>

        {/* Search Input Box */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="max-w-xl mx-auto mb-12"
        >
          <div className="relative">
            <label htmlFor="batchSearchInput" className="sr-only">
              Batch Code
            </label>
            <div className="absolute left-4 top-1/2 -translate-y-1/2">
              <QrCode className="w-5 h-5 text-slate-400" />
            </div>
            <input
              id="batchSearchInput"
              name="batchCode"
              type="text"
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter batch code"
              className="w-full pl-12 pr-32 py-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 transition-all duration-300 text-sm font-medium"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={loading}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-6 py-2.5 bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-400 text-white font-semibold rounded-xl transition-all duration-300 flex items-center gap-2 text-sm shadow-md"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {loading ? "Verifying..." : "Verify"}
            </button>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3"
              >
                <XCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <p className="text-red-700 text-sm">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Results View */}
        <AnimatePresence mode="wait">
          {result && (
            <motion.div
              key={result.batchCode}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.6 }}
            >
              <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-6 mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center">
                    <ShieldCheck className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h3 className="text-emerald-900 font-bold text-lg">
                      {result.isVerified ? "Verified Harvest Batch" : "Harvest Batch Record"}
                    </h3>
                    <p className="text-emerald-700 text-sm">
                      Batch code: {result.batchCode}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleShare}
                    className="px-4 py-2.5 bg-white border border-emerald-200 rounded-xl text-emerald-700 font-medium text-sm hover:bg-emerald-50 transition-colors flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    Share
                  </button>
                </div>
              </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <span className="text-emerald-700 text-xs font-semibold uppercase tracking-wider">
                            {result.productVariety}
                          </span>
                          <h3 className="font-serif text-2xl font-bold text-slate-900 mt-1">
                            {result.productName}
                          </h3>
                        </div>
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold">
                          {result.batchCode}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-center gap-3 p-3 bg-white rounded-xl">
                          <Calendar className="w-5 h-5 text-emerald-600" />
                          <div>
                            <p className="text-slate-500 text-xs">Harvest Date</p>
                            <p className="text-slate-900 font-semibold text-sm">
                              {result.harvestDate
                                ? new Date(result.harvestDate).toLocaleDateString("en-IN", {
                                    dateStyle: "medium",
                                  })
                                : "N/A"}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-white rounded-xl">
                          <MapPin className="w-5 h-5 text-emerald-700" />
                          <div>
                            <p className="text-slate-500 text-xs">Tree Block</p>
                            <p className="text-slate-900 font-semibold text-sm">
                              {result.treeBlock}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {result.farmerNotes && (
                      <div className="bg-amber-50 rounded-2xl p-6 border border-amber-200">
                        <h4 className="text-amber-900 text-sm font-semibold mb-3 flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Farmer&apos;s Notes
                        </h4>
                        <p className="text-amber-800 text-sm leading-relaxed italic">
                          &ldquo;{result.farmerNotes}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Photo & Journey Column */}
                  <div className="space-y-6">
                    {result.images && result.images.length > 0 && (
                      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                        <div className="relative aspect-video rounded-xl overflow-hidden mb-3">
                          <img
                            src={result.images[activeImageIndex]}
                            alt={`Harvest photo ${activeImageIndex + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    )}

                  </div>
                </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
