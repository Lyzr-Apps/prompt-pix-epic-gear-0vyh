'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import type { AIAgentResponse } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { FiClock, FiSend, FiDownload, FiImage, FiRefreshCw, FiX, FiCheck, FiMail, FiUser, FiChevronRight, FiLoader, FiTrash2, FiZap, FiActivity } from 'react-icons/fi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'

// --- Constants ---
const IMAGE_AGENT_ID = '69974622da24aa5b2318049c'
const EMAIL_AGENT_ID = '69974631953ca8351f0efedf'

const STYLES = [
  'Photorealistic',
  'Illustration',
  'Watercolor',
  'Abstract',
  '3D Render',
  'Minimalist',
] as const

type StyleOption = (typeof STYLES)[number]

// --- Interfaces ---
interface HistoryItem {
  id: string
  prompt: string
  style: StyleOption
  imageUrl: string
  imageDescription: string
  styleApplied: string
  promptInterpreted: string
  timestamp: number
  emailSent: boolean
  recipientEmail?: string
}

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Sample Data ---
const SAMPLE_HISTORY: HistoryItem[] = [
  {
    id: 'sample-1',
    prompt: 'A majestic mountain landscape at golden hour with reflective lake',
    style: 'Photorealistic',
    imageUrl: 'https://placehold.co/800x600/1a0f08/e8d5c4?text=Mountain+Landscape',
    imageDescription: 'A breathtaking mountain landscape bathed in golden hour light with a perfectly still lake reflecting the peaks.',
    styleApplied: 'Photorealistic',
    promptInterpreted: 'Mountain landscape at golden hour with reflective lake',
    timestamp: Date.now() - 3600000,
    emailSent: true,
    recipientEmail: 'client@example.com',
  },
  {
    id: 'sample-2',
    prompt: 'Futuristic city skyline with neon lights and flying vehicles',
    style: 'Illustration',
    imageUrl: 'https://placehold.co/800x600/1a0f08/e8d5c4?text=Futuristic+City',
    imageDescription: 'A stunning futuristic cityscape with towering skyscrapers, neon-lit streets, and flying vehicles.',
    styleApplied: 'Illustration',
    promptInterpreted: 'Futuristic city skyline with neon lights and flying vehicles',
    timestamp: Date.now() - 7200000,
    emailSent: false,
  },
  {
    id: 'sample-3',
    prompt: 'Serene Japanese garden with cherry blossoms and koi pond',
    style: 'Watercolor',
    imageUrl: 'https://placehold.co/800x600/1a0f08/e8d5c4?text=Japanese+Garden',
    imageDescription: 'A peaceful Japanese garden rendered in soft watercolor tones with cherry blossoms floating over a koi pond.',
    styleApplied: 'Watercolor',
    promptInterpreted: 'Serene Japanese garden with cherry blossoms and koi pond',
    timestamp: Date.now() - 86400000,
    emailSent: true,
    recipientEmail: 'artist@example.com',
  },
]

// --- Helper: generate unique ID ---
function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

// --- Helper: format relative time ---
function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  return `${days}d ago`
}

// --- Main Page ---
export default function Page() {
  // --- Prompt & Style State ---
  const [prompt, setPrompt] = useState('')
  const [selectedStyle, setSelectedStyle] = useState<StyleOption>('Photorealistic')

  // --- Generation State ---
  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedImage, setGeneratedImage] = useState('')
  const [imageDescription, setImageDescription] = useState('')
  const [styleApplied, setStyleApplied] = useState('')
  const [promptInterpreted, setPromptInterpreted] = useState('')
  const [generateStatus, setGenerateStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // --- Email Form State ---
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [emailSubject, setEmailSubject] = useState('')
  const [messageBody, setMessageBody] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendStatus, setSendStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // --- History State ---
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [showHistory, setShowHistory] = useState(false)

  // --- Sample Data Toggle ---
  const [showSampleData, setShowSampleData] = useState(false)

  // --- Active Agent Tracking ---
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)

  // --- Agent Activity Panel visibility ---
  const [showAgentActivity, setShowAgentActivity] = useState(false)

  // --- Agent Events ---
  const agentActivity = useLyzrAgentEvents(sessionId)

  // --- Prompt textarea ref ---
  const promptRef = useRef<HTMLTextAreaElement>(null)

  // --- Time tracking for relative times ---
  const [currentTime, setCurrentTime] = useState(0)
  useEffect(() => {
    setCurrentTime(Date.now())
    const interval = setInterval(() => setCurrentTime(Date.now()), 60000)
    return () => clearInterval(interval)
  }, [])

  // --- Load history from localStorage ---
  useEffect(() => {
    try {
      const stored = localStorage.getItem('imagecraft-history')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // --- Save history to localStorage ---
  const saveHistory = useCallback((items: HistoryItem[]) => {
    setHistory(items)
    try {
      localStorage.setItem('imagecraft-history', JSON.stringify(items))
    } catch {
      // ignore storage errors
    }
  }, [])

  // --- Generate Image ---
  const handleGenerate = useCallback(async () => {
    const currentPrompt = prompt.trim()
    if (!currentPrompt) return

    setIsGenerating(true)
    setGenerateStatus(null)
    setSendStatus(null)
    setShowEmailForm(false)
    setGeneratedImage('')
    setImageDescription('')
    setStyleApplied('')
    setPromptInterpreted('')
    setActiveAgentId(IMAGE_AGENT_ID)

    // Set processing for agent events
    agentActivity.setProcessing(true)

    const fullPrompt = `Generate an image in ${selectedStyle} style: ${currentPrompt}`

    try {
      const result: AIAgentResponse = await callAIAgent(fullPrompt, IMAGE_AGENT_ID)

      // Capture session ID for agent events
      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        // Extract image from module_outputs at top level
        const artifactFiles = Array.isArray(result?.module_outputs?.artifact_files)
          ? result.module_outputs!.artifact_files
          : []
        const imageUrl = artifactFiles?.[0]?.file_url ?? ''

        // Extract text fields from response
        const agentData = result?.response?.result
        const desc = agentData?.image_description ?? ''
        const appliedStyle = agentData?.style_applied ?? selectedStyle
        const interpreted = agentData?.prompt_interpreted ?? currentPrompt

        if (imageUrl) {
          setGeneratedImage(imageUrl)
          setImageDescription(desc)
          setStyleApplied(appliedStyle)
          setPromptInterpreted(interpreted)
          setShowEmailForm(true)
          setEmailSubject(`Your ${appliedStyle || selectedStyle} Image from ImageCraft`)
          setMessageBody(`Here is your generated image based on the prompt: "${currentPrompt}"`)
          setGenerateStatus({ type: 'success', message: 'Image generated successfully!' })

          // Add to history
          const newItem: HistoryItem = {
            id: generateId(),
            prompt: currentPrompt,
            style: selectedStyle,
            imageUrl,
            imageDescription: desc,
            styleApplied: appliedStyle,
            promptInterpreted: interpreted,
            timestamp: Date.now(),
            emailSent: false,
          }
          saveHistory([newItem, ...history])
        } else {
          setGenerateStatus({ type: 'error', message: 'Image was generated but no file URL was returned. Please try again.' })
        }
      } else {
        const errorMsg = result?.error ?? result?.response?.message ?? 'Failed to generate image. Please try again.'
        setGenerateStatus({ type: 'error', message: errorMsg })
      }
    } catch (err) {
      setGenerateStatus({ type: 'error', message: 'A network error occurred. Please check your connection and try again.' })
    } finally {
      setIsGenerating(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }, [prompt, selectedStyle, history, saveHistory, agentActivity])

  // --- Send Email ---
  const handleSendEmail = useCallback(async () => {
    if (!recipientEmail.trim() || !generatedImage) return

    setIsSending(true)
    setSendStatus(null)
    setActiveAgentId(EMAIL_AGENT_ID)
    agentActivity.setProcessing(true)

    const subject = emailSubject.trim() || 'Your Generated Image from ImageCraft'
    const body = messageBody.trim() || `Here is your generated image.`
    const message = `Send an email to ${recipientEmail.trim()} with subject "${subject}" and body "${body}". Attach this image: ${generatedImage}`

    try {
      const result: AIAgentResponse = await callAIAgent(message, EMAIL_AGENT_ID)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const agentData = result?.response?.result
        const responseStatus = agentData?.status ?? 'sent'
        const responseMessage = agentData?.message ?? 'Email sent successfully!'

        setSendStatus({ type: responseStatus === 'error' ? 'error' : 'success', message: responseMessage })

        // Update history to mark email sent
        const updatedHistory = history.map((item) => {
          if (item.imageUrl === generatedImage && !item.emailSent) {
            return { ...item, emailSent: true, recipientEmail: recipientEmail.trim() }
          }
          return item
        })
        saveHistory(updatedHistory)

        // Clear email form
        setRecipientEmail('')
        setEmailSubject('')
        setMessageBody('')
      } else {
        const errorMsg = result?.error ?? result?.response?.message ?? 'Failed to send email. Please try again.'
        setSendStatus({ type: 'error', message: errorMsg })
      }
    } catch (err) {
      setSendStatus({ type: 'error', message: 'A network error occurred while sending the email.' })
    } finally {
      setIsSending(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }, [recipientEmail, emailSubject, messageBody, generatedImage, history, saveHistory, agentActivity])

  // --- Load History Item ---
  const loadHistoryItem = useCallback((item: HistoryItem) => {
    setPrompt(item.prompt)
    setSelectedStyle(item.style)
    setGeneratedImage(item.imageUrl)
    setImageDescription(item.imageDescription)
    setStyleApplied(item.styleApplied)
    setPromptInterpreted(item.promptInterpreted)
    setShowEmailForm(true)
    setEmailSubject(`Your ${item.styleApplied || item.style} Image from ImageCraft`)
    setMessageBody(`Here is your generated image based on the prompt: "${item.prompt}"`)
    setGenerateStatus(null)
    setSendStatus(null)
    setShowHistory(false)
  }, [])

  // --- Clear History ---
  const clearHistory = useCallback(() => {
    saveHistory([])
  }, [saveHistory])

  // --- Download Image ---
  const handleDownload = useCallback(() => {
    if (!generatedImage) return
    const link = document.createElement('a')
    link.href = generatedImage
    link.download = `imagecraft-${Date.now()}.png`
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }, [generatedImage])

  // --- Email validation ---
  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }

  // Decide which history to display
  const displayHistory = showSampleData && history.length === 0 ? SAMPLE_HISTORY : history

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground font-sans">
        {/* ===== HEADER ===== */}
        <header className="sticky top-0 z-40 border-b-2 border-border bg-background/80 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              {/* Logo */}
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'hsl(24, 80%, 45%)' }}>
                  <FiImage className="w-5 h-5 text-white" />
                </div>
                <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'hsl(24, 80%, 45%)' }}>
                  ImageCraft
                </h1>
              </div>

              {/* Right side controls */}
              <div className="flex items-center gap-3">
                {/* Sample Data Toggle */}
                <div className="flex items-center gap-2">
                  <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">
                    Sample Data
                  </Label>
                  <Switch
                    id="sample-toggle"
                    checked={showSampleData}
                    onCheckedChange={setShowSampleData}
                  />
                </div>

                <Separator orientation="vertical" className="h-6" />

                {/* Agent Activity Toggle */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAgentActivity(!showAgentActivity)}
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <FiActivity className="w-4 h-4" />
                  <span className="hidden sm:inline text-xs">Activity</span>
                  {agentActivity.isProcessing && (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ background: 'hsl(24, 80%, 45%)' }} />
                      <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: 'hsl(24, 80%, 45%)' }} />
                    </span>
                  )}
                </Button>

                {/* History Sheet */}
                <Sheet open={showHistory} onOpenChange={setShowHistory}>
                  <SheetTrigger asChild>
                    <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
                      <FiClock className="w-4 h-4" />
                      <span className="hidden sm:inline text-xs">History</span>
                      {displayHistory.length > 0 && (
                        <Badge variant="secondary" className="ml-1 text-xs px-1.5 py-0">
                          {displayHistory.length}
                        </Badge>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-full sm:w-[420px] bg-background border-l-2 border-border p-0">
                    <SheetHeader className="p-6 pb-4">
                      <SheetTitle className="text-foreground flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <FiClock className="w-5 h-5" style={{ color: 'hsl(24, 80%, 45%)' }} />
                          Generation History
                        </span>
                        {displayHistory.length > 0 && !showSampleData && (
                          <Button variant="ghost" size="sm" onClick={clearHistory} className="text-muted-foreground hover:text-destructive">
                            <FiTrash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </SheetTitle>
                    </SheetHeader>
                    <Separator />
                    <ScrollArea className="h-[calc(100vh-120px)]">
                      <div className="p-4 space-y-3">
                        {displayHistory.length === 0 ? (
                          <div className="text-center py-16">
                            <FiImage className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
                            <p className="text-muted-foreground text-sm font-medium">No generations yet</p>
                            <p className="text-muted-foreground/60 text-xs mt-1">Your generated images will appear here</p>
                          </div>
                        ) : (
                          displayHistory.map((item) => (
                            <button
                              key={item.id}
                              onClick={() => loadHistoryItem(item)}
                              className="w-full text-left group"
                            >
                              <Card className="border-2 border-border hover:border-muted-foreground/30 transition-all duration-300 overflow-hidden">
                                <div className="flex gap-3 p-3">
                                  <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 bg-muted">
                                    <img
                                      src={item.imageUrl}
                                      alt={item.prompt}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).style.display = 'none'
                                      }}
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate leading-tight">
                                      {item.prompt}
                                    </p>
                                    <div className="flex items-center gap-2 mt-1.5">
                                      <Badge variant="secondary" className="text-xs px-1.5 py-0">
                                        {item.style}
                                      </Badge>
                                      {item.emailSent ? (
                                        <Badge className="text-xs px-1.5 py-0" style={{ background: 'hsl(24, 80%, 45%)', color: 'white' }}>
                                          <FiCheck className="w-3 h-3 mr-0.5" />
                                          Sent
                                        </Badge>
                                      ) : (
                                        <Badge variant="outline" className="text-xs px-1.5 py-0 text-muted-foreground">
                                          Not Sent
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-1">
                                      {currentTime > 0 ? formatRelativeTime(item.timestamp) : ''}
                                    </p>
                                  </div>
                                  <FiChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-muted-foreground self-center flex-shrink-0 transition-colors" />
                                </div>
                              </Card>
                            </button>
                          ))
                        )}
                      </div>
                    </ScrollArea>
                  </SheetContent>
                </Sheet>

                {/* Profile avatar */}
                <div className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center">
                  <FiUser className="w-4 h-4 text-muted-foreground" />
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ===== MAIN CONTENT ===== */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            {/* ===== LEFT PANEL - Prompt & Controls ===== */}
            <div className="lg:col-span-2 space-y-6">
              {/* Prompt Card */}
              <Card className="border-2 border-border shadow-lg">
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
                    <FiZap className="w-5 h-5" style={{ color: 'hsl(24, 80%, 45%)' }} />
                    Create Your Image
                  </CardTitle>
                  <CardDescription className="text-sm">
                    Describe what you want to see and choose a style
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  {/* Textarea */}
                  <div className="space-y-2">
                    <Label htmlFor="prompt-input" className="text-sm font-semibold">
                      Prompt
                    </Label>
                    <Textarea
                      ref={promptRef}
                      id="prompt-input"
                      placeholder="Describe your image... e.g., A serene mountain landscape at sunset with reflective waters"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      rows={5}
                      className="resize-none border-2 border-border bg-background rounded-xl text-sm leading-relaxed focus:ring-2 focus:border-transparent"
                      style={{ focusRingColor: 'hsl(24, 80%, 45%)' } as React.CSSProperties}
                      maxLength={1000}
                    />
                    <div className="flex justify-end">
                      <span className={`text-xs ${prompt.length > 500 ? 'text-amber-500' : 'text-muted-foreground'}`}>
                        {prompt.length}/500 suggested
                      </span>
                    </div>
                  </div>

                  {/* Style Selector */}
                  <div className="space-y-3">
                    <Label className="text-sm font-semibold">Style</Label>
                    <div className="flex flex-wrap gap-2">
                      {STYLES.map((style) => {
                        const isSelected = selectedStyle === style
                        return (
                          <button
                            key={style}
                            onClick={() => setSelectedStyle(style)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border-2 transition-all duration-200 ${isSelected ? 'text-white border-transparent shadow-lg' : 'text-muted-foreground border-border hover:border-muted-foreground/40 bg-background'}`}
                            style={isSelected ? { background: 'hsl(24, 80%, 45%)', boxShadow: '0 0 16px hsla(24, 80%, 45%, 0.35)' } : undefined}
                          >
                            {style}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Generate Button */}
                  <Button
                    onClick={handleGenerate}
                    disabled={!prompt.trim() || isGenerating}
                    className="w-full h-12 text-sm font-bold rounded-xl border-0 transition-all duration-300 shadow-lg hover:shadow-xl disabled:opacity-50"
                    style={{ background: 'hsl(24, 80%, 45%)', color: 'white' }}
                  >
                    {isGenerating ? (
                      <span className="flex items-center gap-2">
                        <FiLoader className="w-4 h-4 animate-spin" />
                        Generating...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <FiImage className="w-4 h-4" />
                        Generate Image
                      </span>
                    )}
                  </Button>

                  {/* Generation Status */}
                  {generateStatus && (
                    <div className={`p-3 rounded-xl border-2 text-sm ${generateStatus.type === 'success' ? 'border-green-800/40 bg-green-900/20 text-green-300' : 'border-red-800/40 bg-red-900/20 text-red-300'}`}>
                      <div className="flex items-start gap-2">
                        {generateStatus.type === 'success' ? (
                          <FiCheck className="w-4 h-4 mt-0.5 flex-shrink-0" />
                        ) : (
                          <FiX className="w-4 h-4 mt-0.5 flex-shrink-0" />
                        )}
                        <span>{generateStatus.message}</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Agent Info */}
              <Card className="border-2 border-border">
                <CardContent className="p-4 space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Powered by</p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 p-2 rounded-xl bg-secondary/50">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: activeAgentId === IMAGE_AGENT_ID ? 'hsl(24, 80%, 45%)' : 'hsl(20, 30%, 25%)' }} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">Image Generator Agent</p>
                        <p className="text-xs text-muted-foreground truncate">AI-powered image creation</p>
                      </div>
                      {activeAgentId === IMAGE_AGENT_ID && (
                        <FiLoader className="w-3 h-3 animate-spin ml-auto flex-shrink-0" style={{ color: 'hsl(24, 80%, 45%)' }} />
                      )}
                    </div>
                    <div className="flex items-center gap-3 p-2 rounded-xl bg-secondary/50">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: activeAgentId === EMAIL_AGENT_ID ? 'hsl(24, 80%, 45%)' : 'hsl(20, 30%, 25%)' }} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">Email Sender Agent</p>
                        <p className="text-xs text-muted-foreground truncate">Gmail integration for sharing</p>
                      </div>
                      {activeAgentId === EMAIL_AGENT_ID && (
                        <FiLoader className="w-3 h-3 animate-spin ml-auto flex-shrink-0" style={{ color: 'hsl(24, 80%, 45%)' }} />
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* ===== RIGHT PANEL - Preview & Email ===== */}
            <div className="lg:col-span-3 space-y-6">
              {/* Image Preview */}
              <Card className="border-2 border-border shadow-lg overflow-hidden">
                <CardContent className="p-0">
                  {isGenerating ? (
                    /* Skeleton Loader */
                    <div className="aspect-[4/3] bg-muted relative overflow-hidden">
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                        <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'hsla(24, 80%, 45%, 0.15)' }}>
                          <FiLoader className="w-8 h-8 animate-spin" style={{ color: 'hsl(24, 80%, 45%)' }} />
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-semibold text-foreground">Generating your image...</p>
                          <p className="text-xs text-muted-foreground mt-1">This may take a moment</p>
                        </div>
                      </div>
                      {/* Shimmer effect */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-pulse" />
                    </div>
                  ) : generatedImage || (showSampleData && !generatedImage) ? (
                    /* Image Display */
                    <div>
                      <div className="relative group">
                        <div className="aspect-[4/3] bg-muted overflow-hidden">
                          <img
                            src={generatedImage || (showSampleData ? SAMPLE_HISTORY[0].imageUrl : '')}
                            alt={imageDescription || 'Generated image'}
                            className="w-full h-full object-contain bg-black/20"
                            onError={(e) => {
                              const img = e.target as HTMLImageElement
                              img.style.display = 'none'
                            }}
                          />
                        </div>
                        {/* Overlay buttons */}
                        {(generatedImage || showSampleData) && (
                          <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={handleDownload}
                              className="h-9 w-9 p-0 rounded-xl bg-black/60 hover:bg-black/80 border-0 text-white"
                            >
                              <FiDownload className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setGeneratedImage('')
                                setShowEmailForm(false)
                                setGenerateStatus(null)
                                setSendStatus(null)
                              }}
                              className="h-9 w-9 p-0 rounded-xl bg-black/60 hover:bg-black/80 border-0 text-white"
                            >
                              <FiRefreshCw className="w-4 h-4" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Image Details */}
                      {(imageDescription || styleApplied || promptInterpreted || showSampleData) && (
                        <div className="p-5 border-t-2 border-border space-y-3">
                          {(imageDescription || (showSampleData && !imageDescription)) && (
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Description</p>
                              <div className="text-sm text-foreground leading-relaxed">
                                {renderMarkdown(imageDescription || (showSampleData ? SAMPLE_HISTORY[0].imageDescription : ''))}
                              </div>
                            </div>
                          )}
                          <div className="flex flex-wrap gap-4">
                            {(styleApplied || (showSampleData && !styleApplied)) && (
                              <div>
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Style Applied</p>
                                <Badge variant="secondary" className="text-xs">
                                  {styleApplied || (showSampleData ? SAMPLE_HISTORY[0].styleApplied : '')}
                                </Badge>
                              </div>
                            )}
                            {(promptInterpreted || (showSampleData && !promptInterpreted)) && (
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Prompt Interpreted</p>
                                <p className="text-xs text-muted-foreground truncate">
                                  {promptInterpreted || (showSampleData ? SAMPLE_HISTORY[0].promptInterpreted : '')}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Action buttons row */}
                      {generatedImage && (
                        <div className="px-5 pb-4 flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleGenerate}
                            disabled={isGenerating || !prompt.trim()}
                            className="rounded-xl border-2"
                          >
                            <FiRefreshCw className="w-4 h-4 mr-1.5" />
                            Regenerate
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDownload}
                            className="rounded-xl border-2"
                          >
                            <FiDownload className="w-4 h-4 mr-1.5" />
                            Download
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => setShowEmailForm(!showEmailForm)}
                            className="rounded-xl ml-auto border-0"
                            style={{ background: 'hsl(24, 80%, 45%)', color: 'white' }}
                          >
                            <FiMail className="w-4 h-4 mr-1.5" />
                            {showEmailForm ? 'Hide Email' : 'Send via Email'}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Empty State */
                    <div className="aspect-[4/3] flex flex-col items-center justify-center gap-4 bg-muted/30">
                      <div className="w-20 h-20 rounded-2xl flex items-center justify-center bg-muted">
                        <FiImage className="w-10 h-10 text-muted-foreground/40" />
                      </div>
                      <div className="text-center max-w-xs">
                        <p className="text-sm font-semibold text-muted-foreground">Your generated image will appear here</p>
                        <p className="text-xs text-muted-foreground/60 mt-1">
                          Write a prompt and click Generate to create your image
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Email Form */}
              {(showEmailForm && generatedImage) && (
                <Card className="border-2 border-border shadow-lg">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-bold tracking-tight flex items-center gap-2">
                      <FiMail className="w-5 h-5" style={{ color: 'hsl(24, 80%, 45%)' }} />
                      Send via Gmail
                    </CardTitle>
                    <CardDescription className="text-sm">
                      Share this image with anyone via email
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="email-recipient" className="text-sm font-semibold">
                        Recipient Email *
                      </Label>
                      <Input
                        id="email-recipient"
                        type="email"
                        placeholder="recipient@example.com"
                        value={recipientEmail}
                        onChange={(e) => setRecipientEmail(e.target.value)}
                        className="rounded-xl border-2 border-border h-11"
                      />
                      {recipientEmail && !isValidEmail(recipientEmail) && (
                        <p className="text-xs text-red-400">Please enter a valid email address</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="email-subject" className="text-sm font-semibold">
                        Subject
                      </Label>
                      <Input
                        id="email-subject"
                        type="text"
                        placeholder="Your Generated Image"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        className="rounded-xl border-2 border-border h-11"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="email-body" className="text-sm font-semibold">
                        Message (optional)
                      </Label>
                      <Textarea
                        id="email-body"
                        placeholder="Add a personal message..."
                        value={messageBody}
                        onChange={(e) => setMessageBody(e.target.value)}
                        rows={3}
                        className="resize-none rounded-xl border-2 border-border text-sm"
                      />
                    </div>

                    <Button
                      onClick={handleSendEmail}
                      disabled={isSending || !recipientEmail.trim() || !isValidEmail(recipientEmail)}
                      className="w-full h-11 text-sm font-bold rounded-xl border-0 transition-all duration-300 shadow-lg hover:shadow-xl disabled:opacity-50"
                      style={{ background: 'hsl(24, 80%, 45%)', color: 'white' }}
                    >
                      {isSending ? (
                        <span className="flex items-center gap-2">
                          <FiLoader className="w-4 h-4 animate-spin" />
                          Sending...
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <FiSend className="w-4 h-4" />
                          Send via Gmail
                        </span>
                      )}
                    </Button>

                    {/* Send Status */}
                    {sendStatus && (
                      <div className={`p-3 rounded-xl border-2 text-sm ${sendStatus.type === 'success' ? 'border-green-800/40 bg-green-900/20 text-green-300' : 'border-red-800/40 bg-red-900/20 text-red-300'}`}>
                        <div className="flex items-start gap-2">
                          {sendStatus.type === 'success' ? (
                            <FiCheck className="w-4 h-4 mt-0.5 flex-shrink-0" />
                          ) : (
                            <FiX className="w-4 h-4 mt-0.5 flex-shrink-0" />
                          )}
                          <span>{sendStatus.message}</span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Agent Activity Panel */}
              {showAgentActivity && (
                <Card className="border-2 border-border shadow-lg">
                  <CardContent className="p-4">
                    <AgentActivityPanel
                      isConnected={agentActivity.isConnected}
                      events={agentActivity.events}
                      thinkingEvents={agentActivity.thinkingEvents}
                      lastThinkingMessage={agentActivity.lastThinkingMessage}
                      activeAgentId={agentActivity.activeAgentId}
                      activeAgentName={agentActivity.activeAgentName}
                      isProcessing={agentActivity.isProcessing}
                    />
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </main>

        {/* ===== FOOTER ===== */}
        <footer className="border-t-2 border-border py-6 mt-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-center text-xs text-muted-foreground">
              ImageCraft -- AI-powered image generation and sharing
            </p>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  )
}
