import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  FileText,
  Mic,
  MicOff,
  PhoneOff,
  Stethoscope,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { getAuthBearerHeaders, getAuthSessionToken } from '../../services/localAppStorage';
import type { HealthcareAppointment } from '../../utils/communityHubEngine';
import type { PlatformUser } from '../../types/platform';
import { AppointmentChatDrawer } from './AppointmentChatDrawer';

interface TelehealthPeer {
  peerId: string;
  userId: string;
  name: string;
  role: 'patient' | 'doctor' | 'facility' | 'admin';
}

interface TelehealthVideoModalProps {
  appointment: HealthcareAppointment;
  viewerRole: 'patient' | 'doctor' | 'facility';
  currentUser?: PlatformUser | null;
  onClose: () => void;
  onUpdatedAppointment: (updated: HealthcareAppointment) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatDurationClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TelehealthVideoModal: React.FC<TelehealthVideoModalProps> = ({
  appointment,
  viewerRole,
  onClose,
  onUpdatedAppointment,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const selfPeerIdRef = useRef<string>('');

  const [peers, setPeers] = useState<TelehealthPeer[]>([]);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'closed' | 'error'>('connecting');
  const [mediaNotice, setMediaNotice] = useState<string>('');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [ringNotice, setRingNotice] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [connectionNotice, setConnectionNotice] = useState('');

  const signalCallState = useCallback(
    async (action: 'ring' | 'join' | 'end') => {
      try {
        const res = await fetch(
          `/api/healthcare/appointments/${encodeURIComponent(appointment.id)}/call`,
          {
            method: 'POST',
            credentials: 'include',
            headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ action }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.appointment) {
          onUpdatedAppointment(data.appointment);
        }
      } catch {
        // Non-blocking call telemetry update
      }
    },
    [appointment.id, onUpdatedAppointment]
  );

  // Elapsed call timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const closePeerConnection = useCallback((peerId: string) => {
    pendingIceCandidatesRef.current.delete(peerId);
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore close failure
      }
      peerConnectionsRef.current.delete(peerId);
    }
    if (peerConnectionsRef.current.size === 0) {
      setHasRemoteStream(false);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (remotePeerId: string): RTCPeerConnection => {
      const existing = peerConnectionsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      } else {
        // Allow receiving remote video/audio even without local camera/mic
        try {
          pc.addTransceiver('video', { direction: 'recvonly' });
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // Ignore older browser fallback
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'ice-candidate',
              toPeerId: remotePeerId,
              candidate: ev.candidate,
            })
          );
        }
      };

      pc.ontrack = (ev) => {
        const [stream] = ev.streams;
        if (stream && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          setHasRemoteStream(true);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          setConnectionNotice('تم الاتصال بغرفة الإشارة لكن تعذر إنشاء مسار الفيديو. إذا كان الطرفان على شبكتين مختلفتين، يلزم إعداد خادم TURN.');
          closePeerConnection(remotePeerId);
        } else if (pc.connectionState === 'closed') {
          closePeerConnection(remotePeerId);
        }
      };

      peerConnectionsRef.current.set(remotePeerId, pc);
      return pc;
    },
    [closePeerConnection]
  );

  useEffect(() => {
    let cancelled = false;

    const initMediaAndSocket = async () => {
      void signalCallState('ring');

      // Acquire local camera & microphone gracefully
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        } catch {
          // Try audio-only fallback
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            if (cancelled) {
              audioOnly.getTracks().forEach((t) => t.stop());
              return;
            }
            localStreamRef.current = audioOnly;
            setVideoEnabled(false);
            setMediaNotice('الكاميرا غير متوفرة — تم الاتصال عبر الصوت والمحادثة المباشرة.');
          } catch {
            setAudioEnabled(false);
            setVideoEnabled(false);
            setMediaNotice(
              'تم الانضمام لغرفة الاستشارة (الكاميرا والميكروفون غير متاحين على هذا الجهاز — يمكنك استخدام المحادثة وإرسال الملفات والصور مباشرة).'
            );
          }
        }
      } else {
        setAudioEnabled(false);
        setVideoEnabled(false);
        setMediaNotice(
          window.isSecureContext
            ? 'انضممت إلى الغرفة، لكن هذا المتصفح لا يوفّر الكاميرا والميكروفون. يمكنك استخدام المحادثة وتبادل التقارير.'
            : 'المتصفح يحجب الكاميرا والميكروفون لأن الرابط يعمل عبر HTTP. يلزم HTTPS موثوق لتفعيل الاتصال الصوتي والمرئي.'
        );
      }

      if (cancelled) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthSessionToken();
      const qs = new URLSearchParams({ appointmentId: appointment.id });
      if (token) qs.set('token', token);
      const wsUrl = `${proto}//${window.location.host}/ws/telehealth?${qs.toString()}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsState('connected');
        void signalCallState('join');
      };

      ws.onmessage = async (event) => {
        if (cancelled) return;
        let msg: any;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'room-state') {
          selfPeerIdRef.current = msg.self?.peerId || '';
          const roomPeers: TelehealthPeer[] = Array.isArray(msg.peers) ? msg.peers : [];
          setPeers(roomPeers);

          for (const remotePeer of roomPeers) {
            const pc = createPeerConnection(remotePeer.peerId);
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'offer',
                    toPeerId: remotePeer.peerId,
                    sdp: pc.localDescription,
                  })
                );
              }
            } catch {
              // Ignore offer negotiation glitch
            }
          }
        } else if (msg.type === 'peer-joined' && msg.peer) {
          const joined: TelehealthPeer = msg.peer;
          setPeers((prev) =>
            prev.some((p) => p.peerId === joined.peerId) ? prev : [...prev, joined]
          );
        } else if (msg.type === 'peer-left') {
          const leftId = String(msg.peerId || '');
          setPeers((prev) => prev.filter((p) => p.peerId !== leftId));
          closePeerConnection(leftId);
        } else if (msg.type === 'offer' && msg.fromPeerId && msg.sdp) {
          const fromId = String(msg.fromPeerId);
          const pc = createPeerConnection(fromId);
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            const pendingCandidates = pendingIceCandidatesRef.current.get(fromId) || [];
            pendingIceCandidatesRef.current.delete(fromId);
            for (const candidate of pendingCandidates) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'answer',
                  toPeerId: fromId,
                  sdp: pc.localDescription,
                })
              );
            }
          } catch {
            // Ignore SDP handling failure
          }
        } else if (msg.type === 'answer' && msg.fromPeerId && msg.sdp) {
          const pc = peerConnectionsRef.current.get(String(msg.fromPeerId));
          if (pc) {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              const fromId = String(msg.fromPeerId);
              const pendingCandidates = pendingIceCandidatesRef.current.get(fromId) || [];
              pendingIceCandidatesRef.current.delete(fromId);
              for (const candidate of pendingCandidates) {
                await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
              }
            } catch {
              // Ignore answer failure
            }
          }
        } else if (msg.type === 'ice-candidate' && msg.fromPeerId && msg.candidate) {
          const fromId = String(msg.fromPeerId);
          const pc = peerConnectionsRef.current.get(fromId);
          if (!pc || !pc.remoteDescription) {
            const candidates = pendingIceCandidatesRef.current.get(fromId) || [];
            candidates.push(msg.candidate as RTCIceCandidateInit);
            pendingIceCandidatesRef.current.set(fromId, candidates);
          } else {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            } catch {
              // Ignore ICE failure
            }
          }
        } else if (msg.type === 'hangup' && msg.fromPeerId) {
          closePeerConnection(String(msg.fromPeerId));
        }
      };

      ws.onerror = () => {
        if (!cancelled) {
          setWsState('error');
          setConnectionNotice('تعذر الوصول إلى غرفة الاتصال. تحقق من اتصال الشبكة وتسجيل الدخول، وأن الموعد يخص حساب الطبيب أو المريض.');
        }
      };

      ws.onclose = (event) => {
        if (!cancelled) {
          setWsState('closed');
          if (event.code !== 1000) {
            setConnectionNotice((notice) => notice || 'أغلق الخادم اتصال الغرفة. تحقق من صلاحية الموعد والجلسة، ثم أعد فتح غرفة الاستشارة.');
          }
        }
      };
    };

    void initMediaAndSocket();

    return () => {
      cancelled = true;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'hangup' }));
        } catch {
          // Ignore send failure on unmount
        }
      }
      wsRef.current?.close();
      wsRef.current = null;
      peerConnectionsRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // Ignore
        }
      });
      peerConnectionsRef.current.clear();
      pendingIceCandidatesRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
  }, [appointment.id, closePeerConnection, createPeerConnection, signalCallState]);

  const toggleAudio = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !audioEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'media-state', audioEnabled: next, videoEnabled })
      );
    }
  };

  const toggleVideo = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !videoEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setVideoEnabled(next);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'media-state', audioEnabled, videoEnabled: next })
      );
    }
  };

  const handleEndCall = async () => {
    await signalCallState('end');
    onClose();
  };

  const handleRingCounterpart = async () => {
    await signalCallState('ring');
    setRingNotice('تم إرسال تنبيه فوري للطرف الآخر للانضمام إلى مكالمة الفيديو.');
    window.setTimeout(() => setRingNotice(''), 4000);
  };

  const counterpartLabel = useMemo(() => {
    if (viewerRole === 'patient') {
      return appointment.doctorName || appointment.facilityName;
    }
    return appointment.patientName;
  }, [viewerRole, appointment]);

  const attachments = Array.isArray(appointment.attachments) ? appointment.attachments : [];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telehealth-video-title"
      data-testid="telehealth-video-modal"
      className="fixed inset-0 z-[80] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-6xl h-[92vh] sm:h-[88vh] bg-[#0F172A] text-white rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="px-4 py-3 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 id="telehealth-video-title" className="text-sm sm:text-base font-extrabold truncate">
                غرفة الاستشارة المرئية المباشرة — {counterpartLabel}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-mono-num text-emerald-300">{appointment.bookingCode}</span>
                <span>·</span>
                <span>{appointment.specialty}</span>
                <span>·</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    wsState === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                  }`}
                >
                  {wsState === 'connected'
                    ? peers.length > 0
                      ? `متصل (${peers.length + 1} مشاركين)`
                      : 'الغرفة جاهزة — بانتظار الطرف الآخر'
                    : wsState === 'error' || wsState === 'closed'
                      ? 'تعذر الاتصال بالغرفة'
                      : 'جاري الاتصال بالغرفة...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold tabular-nums text-slate-200">
              {formatDurationClock(elapsedSeconds)}
            </div>
            <button
              type="button"
              onClick={handleRingCounterpart}
              className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تنبيه الطرف الآخر</span>
            </button>
            <button
              type="button"
              onClick={handleEndCall}
              aria-label="إغلاق نافذة الاتصال"
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Notices */}
        {(mediaNotice || ringNotice || connectionNotice) && (
          <div className="px-4 py-2 bg-slate-800/90 border-b border-slate-700 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>{ringNotice || connectionNotice || mediaNotice}</span>
          </div>
        )}

        {/* Main Workspace Split */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Video Stage */}
          <div className="lg:col-span-7 relative bg-slate-950 flex flex-col min-h-[260px]">
            <div className="relative flex-1 flex items-center justify-center overflow-hidden p-3">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover rounded-xl bg-slate-900 ${
                  hasRemoteStream ? 'block' : 'hidden'
                }`}
              />

              {!hasRemoteStream && (
                <div className="w-full h-full rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center">
                    <Users className="w-8 h-8 text-emerald-400" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <p className="text-sm font-bold text-white">
                      {peers.length > 0
                        ? `تم انضمام ${peers.map((p) => p.name).join('، ')}`
                        : `بانتظار دخول ${counterpartLabel} إلى غرفة الفيديو`}
                    </p>
                    <p className="text-xs text-slate-400">
                      يمكنك مشاركة الفحوصات الطبية والرسائل الفورية في اللوحة الجانبية أثناء الانتظار أو خلال المكالمة.
                    </p>
                  </div>
                  {peers.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {peers.map((p) => (
                        <span
                          key={p.peerId}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300"
                        >
                          {p.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Local Self Preview PiP */}
              <div className="absolute bottom-5 left-5 w-32 sm:w-44 aspect-video rounded-xl overflow-hidden border-2 border-slate-700 bg-slate-900 shadow-lg">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    localStreamRef.current && videoEnabled ? 'block' : 'hidden'
                  }`}
                />
                {(!localStreamRef.current || !videoEnabled) && (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[11px] text-slate-300 p-2 text-center">
                    <VideoOff className="w-4 h-4 mb-1 text-slate-400" />
                    <span>الكاميرا متوقفة</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Call Controls */}
            <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800 flex items-center justify-center gap-3 shrink-0">
              <button
                type="button"
                onClick={toggleAudio}
                disabled={!localStreamRef.current}
                aria-label={audioEnabled ? 'كتم الميكروفون' : 'تفعيل الميكروفون'}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 ${
                  audioEnabled
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {audioEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{audioEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}</span>
              </button>

              <button
                type="button"
                onClick={toggleVideo}
                disabled={!localStreamRef.current}
                aria-label={videoEnabled ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 ${
                  videoEnabled
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {videoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{videoEnabled ? 'إيقاف الفيديو' : 'تشغيل الفيديو'}</span>
              </button>

              <button
                type="button"
                onClick={handleEndCall}
                data-testid="telehealth-end-call"
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>إنهاء الاتصال</span>
              </button>
            </div>
          </div>

          {/* Side Clinical Files & Chat Panel */}
          <aside className="lg:col-span-5 bg-[#FAF9F6] text-[#121619] border-t lg:border-t-0 lg:border-r border-slate-800 flex flex-col min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3">
            {attachments.length > 0 && (
              <div className="rounded-xl border border-[#D1CEC5] bg-white p-3 space-y-2">
                <div className="text-xs font-bold text-[#121619]">
                  ملفات وفحوصات المريض المرفقة ({attachments.length})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] p-2 flex items-center gap-2"
                    >
                      {att.kind === 'image' ? (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(att.url)}
                          className="w-10 h-10 rounded-md overflow-hidden border border-[#D1CEC5] shrink-0 cursor-pointer"
                        >
                          <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                        </button>
                      ) : (
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-10 h-10 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0"
                        >
                          <FileText className="w-4 h-4" />
                        </a>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold truncate text-[#121619]">{att.name}</div>
                        {att.kind === 'image' ? (
                          <button
                            type="button"
                            onClick={() => setPreviewUrl(att.url)}
                            className="text-[11px] text-[#0E7C5B] font-semibold hover:underline cursor-pointer"
                          >
                            معاينة الصورة
                          </button>
                        ) : (
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-[#0E7C5B] font-semibold hover:underline"
                          >
                            فتح ملف PDF
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <AppointmentChatDrawer
              appointment={appointment}
              viewerRole={viewerRole}
              onUpdatedAppointment={onUpdatedAppointment}
            />
          </aside>
        </div>
      </div>

      {previewUrl && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="absolute -top-3 -left-3 w-9 h-9 rounded-full bg-white text-slate-900 shadow flex items-center justify-center cursor-pointer"
              aria-label="إغلاق المعاينة"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewUrl}
              alt="معاينة مرفق طبي"
              className="max-w-full max-h-[85vh] rounded-xl border border-white/20 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
