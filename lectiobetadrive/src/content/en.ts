import type { Content } from './types';

export const content: Content = {
  demo: {
    title: 'Neuroscience — An introduction',
    text: `
# 1. The basics of the brain
## 1.1 General structure
Your brain weighs about 1.4 kilograms, roughly as much as a large melon. It makes up only 2% of your body, yet it uses close to 20% of your energy at rest.
Its folded surface is called the cortex. Spread flat, it would cover about one large newspaper page. The folds are no accident: they fit a great deal of surface into a small skull.
Beneath the cortex lie older regions. The cerebellum coordinates your movements. The brainstem keeps your breathing and heartbeat going, without ever asking your opinion.
## 1.2 Neurons
The human brain holds about 86 billion neurons. Each one looks like a tree: branches, the dendrites, receive messages; a trunk, the axon, carries them further.
A neuron speaks in electrical impulses. Each impulse lasts barely a thousandth of a second. Its strength carries no message; its rhythm does: a few impulses per second for a whisper, several hundred for a shout.
Electromagnetism is a fundamental branch of physics that studies the interactions between electric charges and magnetic fields. It also lets us listen to neurons from outside: the activity of millions of cells creates a very faint field, which sensors placed around the head can measure.
## 1.3 Synapses
Two neurons almost never touch. Between them remains a tiny gap, the synapse, thousands of times thinner than a hair.
To cross it, the message changes its nature. The electrical impulse releases molecules, the neurotransmitters, which drift across the gap and wake the next neuron.
A single neuron can form thousands of synapses. In all, there are probably more than a hundred trillion of them.
# 2. How it works
## 2.1 Sending information
Cells produce energy thanks to mitochondria. Neurons use a great deal of it, because they must recharge after every message.
Not all cables run at the same speed. A bare axon transmits at about one metre per second, the pace of a stroll. An axon wrapped in myelin can exceed one hundred metres per second, or 360 km/h.
As you read this sentence, the image of each word leaves your eyes, reaches the back of your head, then joins the language regions. The whole trip takes a fraction of a second.
## 2.2 Brain plasticity
Your brain is not carved in stone. Everything you learn changes the strength of certain connections: those used often grow stronger, the others fade. This is called plasticity.
In London, taxi drivers had to memorise thousands of streets. When researchers studied their brains, they found that part of the hippocampus, a region involved in finding one’s way, was larger than in other people.
This flexibility does not vanish with age. It slows down, but an adult can still learn a language, an instrument or a new way of reading.
## 2.3 Memory and learning
Rereading gives the feeling of knowing. Testing yourself is what really makes you learn. This gap has been studied at length and is called the testing effect.
Memory also likes intervals. Four sessions of fifteen minutes spread over a week often leave more behind than a single hour.
Finally, sleep sorts things out. During the night, the brain replays part of what it has lived through and strengthens the memories worth keeping.
# 3. Applications
## 3.1 Artificial intelligence
Artificial neural networks are loosely inspired by the brain. They link simple computing units and adjust the strength of their connections from examples.
The resemblance soon ends. A brain learns from few examples and runs on about twenty watts, the power of a small light bulb. Large computer models need far more examples and far more energy.
## 3.2 Modern medicine
Understanding the circuits of the brain already helps to heal. In Parkinson’s disease, fine electrodes placed deep inside can reduce tremors.
A cochlear implant turns sounds into electrical signals and sends them straight to the auditory nerve. Deaf people can thus perceive speech.
Other devices, still experimental, translate brain activity into the movements of a robotic arm or into words on a screen. This time, the reading goes the other way.`,
  },
  test: {
    title: 'Silent reading',
    text: `
For a long time, reading meant reading aloud. In ancient libraries people murmured, pronounced each word, or had texts read to them. At the end of the fourth century, Augustine visited Ambrose, the bishop of Milan, and was struck by what he saw: his eyes ran over the page, but his voice and tongue were at rest.
The texts of the time did not help. Words were often written without spaces, stuck to one another. You had to pronounce them to tell them apart. From the seventh century on, Irish monks began to leave a blank between words. The change looks tiny. It was immense: the eye could now recognise a word at a single glance.
Little by little, reading became private. People read alone, faster, sometimes in secret. Libraries began to demand silence, and readers started writing notes in their books.
Today, an adult reading silently in English, the most studied language, covers about 240 words per minute, much faster than aloud. But this figure varies a great deal with the text, tiredness and desire. The right speed is the one at which the story stays clear.`,
    questions: [
      { ask: 'What surprises Augustine about Ambrose?', right: 'He reads without speaking', wrong: ['He reads standing up', 'He reads very slowly'] },
      { ask: 'Why did old texts have to be pronounced?', right: 'The words were not separated', wrong: ['The ink was fading', 'The language was forgotten'] },
      { ask: 'Who began to leave a blank between words?', right: 'Irish monks', wrong: ['Venetian printers', 'Greek philosophers'] },
      { ask: 'What is the right speed, according to the text?', right: 'The one where the story stays clear', wrong: ['The fastest possible', 'The speed of the voice'] },
    ],
  },
  hero: ['Your', 'books,', 'at the', 'speed', 'of your', 'eyes.'],
};
