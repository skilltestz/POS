'use client'

import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import type { Tables } from '@/types/database'

type Branch = Tables<'branches'>

interface BranchContextType {
  branches: Branch[]
  selectedBranchId: string
  selectedBranch: Branch | null
  setSelectedBranchId: (id: string) => void
}

const BranchContext = createContext<BranchContextType>({
  branches: [],
  selectedBranchId: '',
  selectedBranch: null,
  setSelectedBranchId: () => {},
})

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [selectedBranchId, setSelectedBranchIdState] = useState<string>('')

  const setSelectedBranchId = useCallback((id: string) => {
    setSelectedBranchIdState(id)
    localStorage.setItem('longme_branch', id)
  }, [])

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    const load = async () => {
      const [{ data: bData }, { data: authData }] = await Promise.all([
        supabase.from('branches').select('*').eq('is_active', true).order('name'),
        supabase.auth.getUser(),
      ])
      if (cancelled) return

      const bList = bData ?? []
      setBranches(bList)
      if (bList.length === 0) return

      const stored = localStorage.getItem('longme_branch')
      if (stored && bList.find(b => b.id === stored)) {
        setSelectedBranchIdState(stored)
        return
      }

      if (authData.user) {
        const { data: profile } = await supabase
          .from('users')
          .select('default_branch_id')
          .eq('id', authData.user.id)
          .single()
        if (cancelled) return
        if (profile?.default_branch_id && bList.find(b => b.id === profile.default_branch_id)) {
          setSelectedBranchIdState(profile.default_branch_id)
          return
        }
      }

      setSelectedBranchIdState(bList[0].id)
    }

    load()

    // Re-load when the page is restored from bfcache — without this, the
    // context keeps stale branch data after Back/Forward navigation.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) load()
    }
    window.addEventListener('pageshow', onPageShow)

    return () => {
      cancelled = true
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  const selectedBranch = branches.find(b => b.id === selectedBranchId) ?? null

  return (
    <BranchContext.Provider value={{ branches, selectedBranchId, selectedBranch, setSelectedBranchId }}>
      {children}
    </BranchContext.Provider>
  )
}

export function useBranch() {
  return useContext(BranchContext)
}
