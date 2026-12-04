import React, { useState } from 'react';

export default function HookletBuilder() {
  const [targetUrl, setTargetUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState(null);
  const [generatingHooklet, setGeneratingHooklet] = useState(false);
  const [hookletResult, setHookletResult] = useState(null);

  async function handleAnalyze() {
    if (!targetUrl.trim()) {
      setError('Enter a target URL to analyze');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setHookletResult(null);

    try {
      const token = localStorage.getItem('dominate_token');
      const baseUrl = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${baseUrl}/api/v1/hooklets/auto-generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ target_url: targetUrl }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Analysis failed (${res.status})`);
      }

      const data = await res.json();
      setAnalysis(data);
    } catch (err) {
      setError(err.message || 'Failed to analyze target');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateHooklet() {
    if (!analysis) return;

    setGeneratingHooklet(true);
    setError(null);

    try {
      const token = localStorage.getItem('dominate_token');
      const baseUrl = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${baseUrl}/api/v1/hooklets/auto-generate/build`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ target_url: targetUrl, modules: analysis.suggested_modules }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Build failed (${res.status})`);
      }
      const data = await res.json();
      setHookletResult(data);
    } catch (err) {
      setError(err.message || 'Failed to build hooklet');
    } finally {
      setGeneratingHooklet(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200 text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30';

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-200">Auto Hooklet Builder</h2>
        <p className="text-gray-500 text-sm mt-1">
          Analyze a target URL and auto-generate an optimized hooklet
        </p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {/* Input */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
        <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">Target</h3>
        <div className="flex gap-3">
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            className={`${inputClass} flex-1`}
            placeholder="https://target-application.example.com"
            onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
          />
          <button
            onClick={handleAnalyze}
            disabled={analyzing}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500
                       text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap
                       focus:outline-none focus:ring-2 focus:ring-red-500/50"
          >
            {analyzing ? 'Analyzing...' : 'Analyze Target'}
          </button>
        </div>
      </div>

      {/* Analysis Results */}
      {analysis && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Forms Detected */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                Forms Detected ({analysis.forms?.length || 0})
              </h3>
              {(analysis.forms || []).map((form, i) => (
                <div key={i} className="bg-neutral-900 border border-gray-700 rounded-md p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="badge bg-cyan-900/50 text-cyan-400">{form.method}</span>
                    <span className="text-xs text-gray-300 font-mono">{form.action}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {form.fields.map((f) => (
                      <span key={f} className="px-1.5 py-0.5 bg-gray-800 text-gray-400 text-xs rounded font-mono">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* CSP */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                CSP Policy
              </h3>
              {analysis.csp ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${analysis.csp.detected ? 'bg-yellow-500' : 'bg-green-500'}`} />
                    <span className="text-sm text-gray-300">
                      {analysis.csp.detected ? 'CSP Detected' : 'No CSP Detected'}
                    </span>
                  </div>
                  {analysis.csp.policy && (
                    <pre className="bg-neutral-900 border border-gray-700 rounded-md p-2 text-xs text-gray-400 font-mono overflow-x-auto whitespace-pre-wrap">
                      {analysis.csp.policy}
                    </pre>
                  )}
                  {analysis.csp.bypass_possible && (
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-green-500" />
                      <span className="text-sm text-green-400">Bypass possible</span>
                    </div>
                  )}
                  {analysis.csp.bypass_via && (
                    <p className="text-xs text-gray-500">{analysis.csp.bypass_via}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-600">No CSP analysis available.</p>
              )}
            </div>

            {/* WAF */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                WAF Detection
              </h3>
              {analysis.waf ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${analysis.waf.detected ? 'bg-red-500' : 'bg-green-500'}`} />
                    <span className="text-sm text-gray-300">
                      {analysis.waf.detected ? `${analysis.waf.type} Detected` : 'No WAF Detected'}
                    </span>
                  </div>
                  {analysis.waf.confidence && (
                    <div className="text-xs text-gray-500">
                      Confidence: <span className="text-gray-300 font-mono">{(analysis.waf.confidence * 100).toFixed(0)}%</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-600">No WAF analysis available.</p>
              )}
            </div>

            {/* Frameworks */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                Frameworks Detected ({analysis.frameworks?.length || 0})
              </h3>
              {(analysis.frameworks || []).map((fw, i) => (
                <div key={i} className="flex items-center justify-between bg-neutral-900 border border-gray-700 rounded-md px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-200">{fw.name}</span>
                    {fw.version && (
                      <span className="text-xs text-gray-500 font-mono">v{fw.version}</span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500">
                    {(fw.confidence * 100).toFixed(0)}% match
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Suggested Modules */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
              Suggested Modules
            </h3>
            <div className="flex flex-wrap gap-2">
              {(analysis.suggested_modules || []).map((mod) => {
                const cat = mod.split('/')[0];
                const CATEGORY_COLORS = {
                  recon: 'bg-cyan-900/50 text-cyan-400',
                  creds: 'bg-red-900/50 text-red-400',
                  spy: 'bg-purple-900/50 text-purple-400',
                  network: 'bg-blue-900/50 text-blue-400',
                };
                const color = CATEGORY_COLORS[cat] || 'bg-gray-800 text-gray-400';
                return (
                  <span key={mod} className={`badge ${color}`}>{mod}</span>
                );
              })}
            </div>

            <button
              onClick={handleGenerateHooklet}
              disabled={generatingHooklet}
              className="mt-2 px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500
                         text-white text-sm font-medium rounded-md transition-colors
                         focus:outline-none focus:ring-2 focus:ring-red-500/50"
            >
              {generatingHooklet ? 'Generating Hooklet...' : 'Generate Hooklet from Analysis'}
            </button>
          </div>

          {/* Hooklet Result */}
          {hookletResult && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                Generated Hooklet
              </h3>

              <div className="bg-neutral-900 border border-gray-700 rounded-md p-4 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-sm font-semibold text-gray-200">{hookletResult.name}</span>
                  <span className="badge bg-green-900/50 text-green-400">{hookletResult.status}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-gray-500">
                  <div>
                    <span className="text-gray-600">ID: </span>
                    <span className="font-mono">{hookletResult.hooklet_id}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Size: </span>
                    <span className="font-mono">
                      {hookletResult.payload_size < 1024
                        ? `${hookletResult.payload_size} B`
                        : `${(hookletResult.payload_size / 1024).toFixed(1)} KB`}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {(hookletResult.modules || []).map((m) => (
                    <span key={m} className="px-1.5 py-0.5 bg-gray-800 text-gray-400 text-xs rounded font-mono">{m}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
