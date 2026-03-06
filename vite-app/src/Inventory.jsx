import React, { useState } from 'react';
import {
  Search,
  Bell,
  User,
  LayoutDashboard,
  Box,
  Tags,
  FileText,
  Settings,
  ChevronDown,
  TicketPercent,
  Download,
  Filter,
  Plus,
  Minus,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
  History,
} from 'lucide-react';

export default function Inventory({ setCurrentPage }) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deleteItemLocation, setDeleteItemLocation] = useState(null); // stores item ID to delete
  
  // Dummy Initial Data
  const [inventoryData, setInventoryData] = useState([
    {
      id: 'SKU-104',
      name: 'Bluetooth Speaker',
      description: 'Portable waterproof speaker',
      category: 'Electronics',
      stock: 45,
      threshold: 10,
      price: '$59.00',
      img: '🔊',
    },
    {
      id: 'SKU-209',
      name: 'Fitness Band',
      description: 'Activity tracker with HR monitor',
      category: 'Electronics',
      stock: 8,
      threshold: 15,
      price: '$35.00',
      img: '⌚',
    },
    {
      id: 'SKU-311',
      name: 'Water Bottle',
      description: 'Stainless steel insulated 32oz',
      category: 'Lifestyles',
      stock: 0,
      threshold: 20,
      price: '$24.00',
      img: '💧',
    },
    {
      id: 'SKU-099',
      name: 'Classic Sunglasses',
      description: 'UV400 polarized lenses',
      category: 'Accessories',
      stock: 120,
      threshold: 30,
      price: '$15.00',
      img: '🕶️',
    },
    {
      id: 'SKU-112',
      name: 'Leather Wallet',
      description: 'Genuine leather bifold',
      category: 'Accessories',
      stock: 12,
      threshold: 15,
      price: '$45.00',
      img: '👛',
    },
  ]);

  // Handle Quick Stepper (+/-)
  const updateStock = (id, change) => {
    setInventoryData(prevData =>
      prevData.map(item => {
        if (item.id === id) {
          const newStock = Math.max(0, item.stock + change);
          return { ...item, stock: newStock };
        }
        return item;
      })
    );
  };

  // Handle Delete Confirmation
  const handleDeleteConfirm = () => {
    if (deleteItemLocation) {
      setInventoryData(prevData => prevData.filter(item => item.id !== deleteItemLocation));
      setDeleteItemLocation(null);
    }
  };

  // Determine Status Badge
  const getStatusBadge = (stock, threshold) => {
    if (stock === 0) {
      return <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700 border border-red-200">Out of Stock</span>;
    }
    if (stock < threshold) {
      return <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-700 border border-orange-200">Low Stock</span>;
    }
    return <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 border border-green-200">In Stock</span>;
  };

  return (
    <div className="flex bg-[#F3F4F6] min-h-screen text-slate-800 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between hidden md:flex shrink-0 shadow-sm z-20 relative">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-slate-200 mb-4">
            <h1 className="text-2xl font-bold flex items-center gap-2 text-slate-900 tracking-tight cursor-pointer" onClick={() => setCurrentPage?.('dashboard')}>
              <Box className="text-[#f97316]" /> SmartStock
            </h1>
          </div>

          <nav className="flex flex-col gap-1 px-4">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4 px-2">Main</div>
            <button onClick={() => setCurrentPage?.('dashboard')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <LayoutDashboard size={20} /> Dashboard
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <User size={20} /> Admin
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Inventory</div>
            <button onClick={() => setCurrentPage?.('inventory')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 bg-slate-100 text-[#1e3a8a] rounded-lg font-medium transition-colors cursor-pointer">
              <Box size={20} /> Products
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <Tags size={20} /> Categories
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Marketing</div>
            <button onClick={() => setCurrentPage?.('promotions')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <TicketPercent size={20} /> Promotions
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Reports</div>
            <button onClick={() => setCurrentPage?.('auditlogs')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <History size={20} /> Activity Logs
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <FileText size={20} /> Sales Report
            </button>
          </nav>
        </div>

        <div className="p-4">
          <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
            <Settings size={20} /> Settings
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="bg-white h-16 border-b border-slate-200 flex items-center justify-between px-6 shrink-0 shadow-sm z-10 relative">
          <div className="flex items-center gap-6 flex-1">
            <div className="relative w-96 hidden lg:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="Search inventory..."
                className="w-full bg-slate-100 border-none rounded-md py-2 pl-10 pr-12 text-sm focus:ring-2 focus:ring-[#1e3a8a]/20 outline-none"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <kbd className="hidden sm:inline-block border border-slate-300 rounded px-1.5 text-[10px] font-sans font-medium text-slate-500 bg-white">⌘</kbd>
                <kbd className="hidden sm:inline-block border border-slate-300 rounded px-1.5 text-[10px] font-sans font-medium text-slate-500 bg-white">K</kbd>
              </div>
            </div>

            <div className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 px-2 py-1 rounded-md transition-colors border border-transparent hover:border-slate-200">
              <span className="text-sm font-medium text-slate-700">HQ Branch</span>
              <ChevronDown size={16} className="text-slate-500" />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
              <Bell size={20} />
            </button>

            <div className="h-8 w-[1px] bg-slate-200 mx-1"></div>

            <div className="flex items-center gap-3 cursor-pointer pl-2">
              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-bold overflow-hidden">
                <img src="https://i.pravatar.cc/150?u=a042581f4e29026024d" alt="Profile" />
              </div>
              <ChevronDown size={14} className="text-slate-500" />
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-6 space-y-6">

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#1e3a8a] flex items-center gap-3">
                Inventory List 
                <span className="bg-blue-100 text-[#1e3a8a] text-sm px-2.5 py-0.5 rounded-full font-bold">
                  {inventoryData.length} items
                </span>
              </h1>
              <p className="text-slate-500 mt-1 text-sm">Manage, track, and update your product catalog.</p>
            </div>
            
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm inline-flex items-center gap-2">
                <Download size={16} /> Import / Export <ChevronDown size={14} />
              </button>
              <button 
                onClick={() => setIsAddModalOpen(true)}
                className="bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Plus size={16} /> Add Product
              </button>
            </div>
          </div>

          {/* Filters Section */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-center">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text" 
                placeholder="Search by Name or SKU..." 
                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
              />
            </div>
            
            <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              <div className="flex items-center gap-2 text-sm text-slate-500 font-medium whitespace-nowrap">
                <Filter size={16} /> Filters:
              </div>
              <select className="bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 min-w-[140px]">
                <option>All Categories</option>
                <option>Electronics</option>
                <option>Lifestyles</option>
                <option>Accessories</option>
              </select>
              <select className="bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 min-w-[140px]">
                <option>All Suppliers</option>
                <option>TechCorp</option>
                <option>StyleBrand Inc.</option>
              </select>
              <select className="bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 min-w-[140px]">
                <option>Stock Status</option>
                <option>In Stock</option>
                <option>Low Stock</option>
                <option>Out of Stock</option>
              </select>
            </div>
          </div>

          {/* Smart Product Table */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-xs uppercase tracking-wider">
                    <th className="py-4 px-6 w-[30%]">Product Info</th>
                    <th className="py-4 px-6">SKU</th>
                    <th className="py-4 px-6">Category</th>
                    <th className="py-4 px-6">Stock Level</th>
                    <th className="py-4 px-6">Price</th>
                    <th className="py-4 px-6 text-center">Status</th>
                    <th className="py-4 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventoryData.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors group">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-2xl shadow-sm border border-slate-200/50 shrink-0">
                            {item.img}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-sm">{item.name}</p>
                            <p className="text-xs text-slate-500 mt-0.5 max-w-[200px] truncate">{item.description}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span className="font-mono text-sm text-slate-600 bg-slate-100 px-2.5 py-1 rounded border border-slate-200">{item.id}</span>
                      </td>
                      <td className="py-4 px-6">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-semibold bg-blue-50 text-[#1e3a8a] rounded-md border border-blue-100 whitespace-nowrap">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-800 text-base w-8">{item.stock}</span>
                            {/* Quick Update Stepper */}
                            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden shadow-sm opacity-0 group-hover:opacity-100 transition-opacity bg-white">
                              <button 
                                onClick={() => updateStock(item.id, -1)}
                                className="px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                              >
                                <Minus size={14} />
                              </button>
                              <div className="w-[1px] h-4 bg-slate-200"></div>
                              <button 
                                onClick={() => updateStock(item.id, 1)}
                                className="px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">TH: {item.threshold}</p>
                        </div>
                      </td>
                      <td className="py-4 px-6 font-semibold text-slate-700">{item.price}</td>
                      <td className="py-4 px-6 text-center">
                        {getStatusBadge(item.stock, item.threshold)}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            className="p-1.5 text-slate-400 hover:bg-blue-50 hover:text-[#1e3a8a] rounded-lg transition-colors border border-transparent hover:border-blue-100 shadow-sm"
                            title="Edit Product"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button 
                            onClick={() => setDeleteItemLocation(item.id)}
                            className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors border border-transparent hover:border-red-100 shadow-sm"
                            title="Delete Product"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {inventoryData.length === 0 && (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-slate-500">
                        No products found. Adjust your filters or add a new product.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Create Product Modal overlay */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Box size={20} className="text-[#1e3a8a]" /> Add New Product
              </h3>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Product Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Wireless Noise-cancelling Headphones" 
                    className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">SKU</label>
                  <input 
                    type="text" 
                    placeholder="e.g. SKU-1029" 
                    className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Category</label>
                  <select className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20">
                    <option>Select Category...</option>
                    <option>Electronics</option>
                    <option>Lifestyles</option>
                    <option>Accessories</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Supplier</label>
                  <input 
                    type="text" 
                    placeholder="Search supplier..." 
                    className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Initial Stock</label>
                    <input 
                      type="number" 
                      placeholder="0"
                      className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5 text-orange-700">Min. Threshold</label>
                    <input 
                      type="number" 
                      placeholder="10"
                      className="w-full bg-orange-50/50 border border-orange-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Unit Price ($)</label>
                    <input 
                      type="text" 
                      placeholder="0.00"
                      className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                    />
                  </div>
                </div>

              </div>
            </div>

            <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50">
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button className="bg-[#f97316] hover:bg-[#ea580c] text-white px-6 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm inline-flex items-center gap-2">
                Save Product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal overlay */}
      {deleteItemLocation && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center text-red-600 mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">Delete Product?</h3>
              <p className="text-sm text-slate-500 mb-6">
                Are you sure you want to delete <span className="font-bold text-slate-700">{deleteItemLocation}</span>? This action cannot be undone.
              </p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeleteItemLocation(null)}
                  className="flex-1 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleDeleteConfirm}
                  className="flex-1 bg-red-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-red-700 transition-colors shadow-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
