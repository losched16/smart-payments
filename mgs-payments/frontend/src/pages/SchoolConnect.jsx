import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL;

export default function SchoolConnect() {
  const { schoolId } = useParams();
  const [searchParams] = useSearchParams();
  const isRefresh = searchParams.get('refresh') === 'true';
  
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    checkConnectionStatus();
  }, [schoolId]);

  async function checkConnectionStatus() {
    try {
      const response = await axios.get(`${API_URL}/api/schools/${schoolId}/status`);
      
      if (response.data.school.connect_onboarding_complete) {
        setStatus('success');
        setMessage('Your payout account is connected and ready!');
      } else {
        setStatus('pending');
        setMessage('Please complete the onboarding process.');
      }
    } catch (error) {
      setStatus('error');
      setMessage(error.response?.data?.message || 'Failed to check connection status');
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        {status === 'loading' && (
          <>
            <Loader2 className="w-12 h-12 animate-spin text-primary-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Checking Connection Status</h2>
          </>
        )}
        
        {status === 'success' && (
          <>
            <div className="bg-green-100 rounded-full p-3 w-fit mx-auto mb-4">
              <CheckCircle className="w-12 h-12 text-green-600" />
            </div>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Connected Successfully!</h2>
            <p className="text-gray-600">{message}</p>
          </>
        )}
        
        {status === 'pending' && (
          <>
            <AlertCircle className="w-12 h-12 text-yellow-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Onboarding Incomplete</h2>
            <p className="text-gray-600 mb-4">{message}</p>
            <button
              onClick={checkConnectionStatus}
              className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
            >
              Refresh Status
            </button>
          </>
        )}
        
        {status === 'error' && (
          <>
            <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Connection Error</h2>
            <p className="text-gray-600">{message}</p>
          </>
        )}
      </div>
    </div>
  );
}
