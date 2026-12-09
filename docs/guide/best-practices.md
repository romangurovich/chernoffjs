# Designing good encodings

Chernoff faces are powerful and easy to misuse. A few habits make them honest and readable.

## Put important variables on salient features

People notice some features far more than others. Roughly, from most to least noticeable:

1. mouth curve (smile/frown)
2. eye size
3. head height and width
4. mouth width, brow slant
5. eye spacing, nose length, mouth opening
6. brow height, jaw width, eye slant
7. pupil size, nose width, ear size, mouth height

`PERCEPTUAL_PRIORITY` holds this order and `autoDimensions` uses it.

## Make expressions mean something

Faces carry emotional meaning whether you intend it or not. A frown reads as *bad*. Align the encoding with the data's valence — map desirable outcomes to smiles, risk to angry brows — or use features without emotional charge (head shape, nose, ears) for neutral variables.

## Don't encode too much

Sixteen features exist, but four to eight well-chosen ones are usually clearer. Leave the rest neutral so the encoded features stand out.

## Use consistent scales

When comparing groups across several charts, fix each dimension's `domain` instead of letting `mapRows` use each data set's own min and max.

## Show a legend

List the mapping next to the faces ("smile = fuel economy, brow angle = horsepower…") and include a neutral face for reference. The `<DatasetGallery>` component on these pages does exactly that with its chips.

## Mind the size

- **2D `minimal` or `classic`** stay legible down to ~50 px.
- **2D `portrait`** and **3D** need ~100 px or more to show their detail.
- Grids of 3D faces render as images; for hundreds of faces, prefer 2D.

## Be careful with people

Realistic faces invite readers to attach identity — gender, ethnicity, age — that your data doesn't contain. Keep skin tone and hair constant unless they encode something, and prefer `clay` or `classic` when realism would distract.
