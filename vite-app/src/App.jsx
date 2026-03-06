import React, { useState } from 'react';
import Dashboard from './Dashboard';
import Promotions from './Promotions';
import Inventory from './Inventory';
import AuditLogs from './AuditLogs';
import './index.css';

function App() {
  const [currentPage, setCurrentPage] = useState('auditlogs');

  return (
    <>
      {currentPage === 'dashboard' && <Dashboard setCurrentPage={setCurrentPage} />}
      {currentPage === 'promotions' && <Promotions setCurrentPage={setCurrentPage} />}
      {currentPage === 'inventory' && <Inventory setCurrentPage={setCurrentPage} />}
      {currentPage === 'auditlogs' && <AuditLogs setCurrentPage={setCurrentPage} />}
    </>
  );
}

export default App;
