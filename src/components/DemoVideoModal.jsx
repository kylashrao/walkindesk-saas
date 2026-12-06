import { Link } from 'react-router-dom'
import Modal from './Modal'

const placeholderVideoId = 'DEMO_VIDEO_'
const videoId = import.meta.env.VITE_DEMO_YOUTUBE_ID?.trim() || placeholderVideoId
const hasVideo = /^[a-zA-Z0-9_-]{11}$/.test(videoId) && videoId !== placeholderVideoId

export default function DemoVideoModal({ onClose }) {
  return (
    <Modal title="WalkInDesk demo" onClose={onClose} wide>
      {hasVideo ? (
        <iframe className="aspect-video w-full rounded-lg bg-black"
          title="WalkInDesk demo video"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
          allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <p className="rounded-lg bg-slate-100 p-5 dark:bg-slate-800">
          The demo video is coming soon. <Link className="font-semibold underline" to="/contact">Contact us to arrange a walkthrough.</Link>
        </p>
      )}
    </Modal>
  )
}
